import { useEffect, useId, useState } from "react";
import type { CSSProperties } from "react";
import { IonAlert, IonButton, IonIcon, IonItem, IonLabel, IonList, IonModal, IonSpinner } from "@ionic/react";
import {
  alertCircleOutline, checkmarkCircle, chevronForward, closeOutline, heart, linkOutline,
  refreshOutline, settingsOutline,
} from "ionicons/icons";
import { useHealth } from "../../../context/HealthContext";
import { useT } from "../../../i18n/I18nContext";
import { wellnessSheetAnimation } from "../../../utils/wellnessSheetAnimation";
import { APPLE_VITAL_TYPES } from "../../../services/health/apple-vitals-sync";
import { VITAL_TABS } from "../vitals/vital-metrics-ui";
import "./apple-health.css";

type Health = NonNullable<ReturnType<typeof useHealth>>;
type Translate = ReturnType<typeof useT>;
type Status = "off" | "on" | "check";

function statusOf(health: Health): Status {
  if (health.vitalsError === "permission") return "check";
  return health.connected ? "on" : "off";
}

/** «hace 5 min», con un reloj que avanza mientras la fila está a la vista. */
function useAgo(at: number | null, t: Translate) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [at]);
  if (!at) return null;
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return t("ahora");
  if (minutes < 60) return t("hace {n} min", { n: String(minutes) });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("hace {n} h", { n: String(hours) });
  return t("hace {n} días", { n: String(Math.floor(hours / 24)) });
}

function statusText(health: Health, ago: string | null, t: Translate) {
  const status = statusOf(health);
  if (status === "check") return t("Revisa permisos");
  if (status === "off") return t("Sin conectar");
  if (health.vitalsSyncing) return t("Conectado · leyendo…");
  if (health.vitalsError) return t("Conectado · no se pudo leer");
  return ago ? t("Conectado · {ago}", { ago }) : t("Conectado");
}

/**
 * AWA-153: Perfil › Conexiones › «Apple Salud». Solo en iPhone con la integración activa.
 * En la interfaz se dice «Apple Salud», nunca el nombre del framework.
 */
export function AppleHealthProfileSection() {
  const health = useHealth();
  const t = useT();
  const [open, setOpen] = useState(false);
  const ago = useAgo(health?.vitalsSyncedAt ?? null, t);
  if (!health || health.source !== "apple-health") return null;
  const status = statusOf(health);

  return (
    <>
      <div className="pf-section-title">
        <IonIcon icon={linkOutline} aria-hidden="true" />
        <h2 id="pf-connections-title">{t("Conexiones")}</h2>
      </div>
      <IonList className="pf-menu pf-account-menu ah-connections" lines="none">
          <IonItem button detail={false} className="pf-menu-row" data-vita-read="true" onClick={() => setOpen(true)}>
            <span slot="start" className="ah-mark ah-mark-small" aria-hidden="true">
              <IonIcon icon={heart} />
            </span>
            <IonLabel className="ion-text-wrap">
              <h3>{t("Apple Salud")}</h3>
              <p className={"ah-status ah-status-" + status}>
                <span className="ah-dot" aria-hidden="true" />
                {statusText(health, ago, t)}
              </p>
            </IonLabel>
            <IonIcon slot="end" className="pf-chevron" icon={chevronForward} aria-hidden="true" />
          </IonItem>
      </IonList>
      {open && <AppleHealthSheet health={health} ago={ago} onClose={() => setOpen(false)} />}
    </>
  );
}

function AppleHealthSheet({ health, ago, onClose }: { health: Health; ago: string | null; onClose: () => void }) {
  const t = useT();
  const titleId = useId();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const status = statusOf(health);

  const connect = async () => {
    setBusy(true);
    try {
      // Sin consentimiento en la app, `connect` lleva a Privacidad: la hoja se cierra para no taparla.
      if (await health.connect() === "consent") setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <IonModal
      className="ah-sheet"
      isOpen={open}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      handle
      aria-labelledby={titleId}
      onDidDismiss={onClose}
      enterAnimation={(base, options) => wellnessSheetAnimation(base, true, options?.currentBreakpoint)}
      leaveAnimation={(base, options) => wellnessSheetAnimation(base, false, options?.currentBreakpoint)}
    >
      <div className="ah-scroll">
        <div className="ah-body">
          <div className="ah-top">
            <span className="ah-mark" aria-hidden="true"><IonIcon icon={heart} /></span>
            <IonButton fill="clear" aria-label={t("Cerrar")} onClick={() => setOpen(false)}>
              <IonIcon slot="icon-only" icon={closeOutline} />
            </IonButton>
          </div>
          <h2 id={titleId}>
            {status === "off" ? t("Trae tus datos de Apple Salud") : t("Apple Salud")}
          </h2>

          {status === "on" && (
            <p className="ah-state ah-state-on" role="status">
              {health.vitalsSyncing
                ? <IonSpinner name="crescent" aria-hidden="true" />
                : <IonIcon icon={health.vitalsError ? alertCircleOutline : checkmarkCircle} aria-hidden="true" />}
              <span>{statusText(health, ago, t)}</span>
            </p>
          )}
          {status === "check" && (
            <p className="ah-state ah-state-check" role="alert">
              <IonIcon icon={alertCircleOutline} aria-hidden="true" />
              <span>{t("No pudimos pedir acceso a Apple Salud. Revisa los permisos en Ajustes e inténtalo de nuevo.")}</span>
            </p>
          )}

          <p className="ah-lead">
            {status === "off"
              ? t("Leemos 8 tipos de datos para tus Vitales mientras usas la app. Nada se escribe en Salud.")
              : t("Tus datos de Salud llegan a Vitales cada vez que abres la app.")}
          </p>

          <ul className="ah-types" aria-label={t("Datos que leemos")}>
            {APPLE_VITAL_TYPES.map((type, index) => (
              <li key={type} style={{ "--ah-i": index } as CSSProperties}>
                <span className="ah-type-icon" aria-hidden="true"><IonIcon icon={VITAL_TABS[type].icon} /></span>
                <span>{t(VITAL_TABS[type].short)}</span>
              </li>
            ))}
          </ul>

          {status === "off" ? (
            <>
              <IonButton expand="block" className="ah-primary" disabled={busy} onClick={() => void connect()}>
                {busy ? <IonSpinner name="crescent" /> : t("Conectar")}
              </IonButton>
              <IonButton expand="block" fill="clear" className="ah-quiet" onClick={() => setOpen(false)}>
                {t("Ahora no")}
              </IonButton>
              <small className="ah-note">{t("Tú eliges qué compartir en la siguiente pantalla.")}</small>
            </>
          ) : (
            <>
              {status === "check" ? (
                <IonButton expand="block" className="ah-primary" disabled={busy} onClick={() => void connect()}>
                  {busy ? <IonSpinner name="crescent" /> : t("Intentar de nuevo")}
                </IonButton>
              ) : (
                <IonButton expand="block" fill="outline" className="ah-secondary" disabled={health.vitalsSyncing}
                  onClick={() => void health.syncVitals()}>
                  <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
                  {t("Actualizar ahora")}
                </IonButton>
              )}
              <IonButton expand="block" fill="clear" className="ah-quiet" onClick={() => void health.openSettings()}>
                <IonIcon slot="start" icon={settingsOutline} aria-hidden="true" />
                {t("Abrir Ajustes")}
              </IonButton>
              <IonButton expand="block" fill="clear" className="ah-danger" onClick={() => setConfirming(true)}>
                {t("Desconectar")}
              </IonButton>
              <small className="ah-note">
                {t("Para quitar el permiso en iOS, ve a Ajustes › Salud › Acceso a datos.")}
              </small>
            </>
          )}
        </div>
      </div>
      <IonAlert
        isOpen={confirming}
        header={t("¿Desconectar Apple Salud?")}
        message={t("Dejaremos de leer Apple Salud. Tus registros anteriores se quedan en tu historial. Para quitar el permiso en iOS, ve a Ajustes › Salud › Acceso a datos.")}
        buttons={[
          { text: t("Cancelar"), role: "cancel" },
          { text: t("Desconectar"), role: "destructive", handler: () => { void health.disconnect(); } },
        ]}
        onDidDismiss={() => setConfirming(false)}
      />
    </IonModal>
  );
}
