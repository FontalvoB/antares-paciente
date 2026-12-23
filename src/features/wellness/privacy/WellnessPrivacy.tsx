import { useEffect, useId, useRef, useState } from "react";
import { ModuleHeading } from "../../../components/shell/ModuleHeading";
import type { ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { IonAlert, IonButton, IonCheckbox } from "@ionic/react";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";
import { registerForPush, unregisterPushDevice } from "../../../utils/pushNotifications";
import { resetWellnessGeneration } from "../generation/generation-store";
import { clearPilotAnalyticsData, PILOT_ANALYTICS_AVAILABLE } from "../analytics/pilot-analytics";
import { wellnessOnboardingService } from "../services/wellness-onboarding-service";
import {
  deleteWellnessData, isWellnessConsentGateEnabled, readWellnessConsent, requireWellnessConsent, saveWellnessConsent,
  WELLNESS_CONSENT_VERSIONS, wellnessPrivacyActor,
} from "./privacy-consent-store";
import type { WellnessConsentScope } from "./privacy-consent-store";
import { downloadWellnessExport } from "./wellness-export";
import { AccountLegalSummary } from "./AccountLegalGate";
import { ServerPrivacyRequests } from "./ServerPrivacyRequests";
import { PilotAnalyticsConsent } from "./PilotAnalyticsConsent";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import "./wellness-privacy.css";
import { VitaEntry } from "../vita";

const SAVE_ERROR = "No pudimos guardar tu decisión. Intenta de nuevo.";
const PURPOSE = "Usamos estos datos para adaptar tu plan, guardar tus registros y mostrar tu progreso.";
const SHARING = "Tu plan y tus registros de bienestar se guardan en el servidor de Vita by Antares y puede verlos el profesional autorizado que te acompaña. No vendemos tus datos de bienestar.";
const SENSITIVE = "Registramos tu edad, peso, cintura, las molestias o los cambios que notas en tu cuerpo, las respuestas a los cuestionarios PAR-Q y NQS, tus signos vitales y tus planes de bienestar.";
const SCOPES: Record<WellnessConsentScope, { title: string; label: string; description: string }> = {
  "sensitive-data": {
    title: "Datos sensibles",
    label: "Acepto el uso de mis datos sensibles para mi plan de bienestar.",
    description: "Puedes retirar este consentimiento al desmarcar la casilla.",
  },
  "apple-health": {
    title: "Apple Health",
    label: "Acepto conectar Apple Health para ver mi actividad y progreso.",
    description: "Al activar Apple Salud, te pediremos acceso de lectura a pasos, distancia, energía de actividad, sueño, frecuencia cardíaca, frecuencia cardíaca en reposo, presión arterial, oxígeno en sangre, peso, temperatura y glucosa. Podrás elegir qué compartir con la app. Las lecturas que se sincronicen irán al servidor de Vita by Antares para tu seguimiento y se verán en tus Vitales.",
  },
  notifications: {
    title: "Notificaciones del dispositivo",
    label: "Acepto registrar este dispositivo para recibir notificaciones.",
    description: "Si activas las notificaciones, el servidor de Vita by Antares guarda un identificador del dispositivo para enviarte avisos. Puedes cambiar el permiso en los ajustes del dispositivo.",
  },
};

/** Qué recogemos, para qué y con quién: misma jerarquía en el muro y en "Privacidad y datos". */
function DataNotice({ level }: { level: 2 | 3 }) {
  const { t } = useI18n();
  const Heading = level === 2 ? "h2" : "h3";
  const items: [string, string][] = [
    ["Qué recogemos", SENSITIVE],
    ["Para qué los usamos", PURPOSE],
    ["Con quién los compartimos", SHARING],
  ];
  return (
    <div className="wellness-privacy-notice">
      {items.map(([title, body]) => (
        <section key={title} className="wellness-privacy-section">
          <Heading>{t(title)}</Heading>
          <p>{t(body)}</p>
        </section>
      ))}
    </div>
  );
}

function ConsentChoice({ scope, actor, onChange }: {
  scope: WellnessConsentScope;
  actor: string;
  onChange?: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const description = `${id}-description`;
  const meta = `${id}-meta`;
  const [error, setError] = useState(false);
  const receipt = readWellnessConsent(scope, actor);
  const copy = SCOPES[scope];

  return (
    <div className="wellness-privacy-choice">
      <p id={description}>{t(copy.description)}</p>
      <div className="wellness-privacy-consent">
        <IonCheckbox
          labelPlacement="end"
          justify="start"
          checked={Boolean(receipt)}
          aria-describedby={`${description} ${meta}`}
          onIonChange={(event) => {
            try {
              saveWellnessConsent(scope, actor, event.detail.checked);
              if (scope === "notifications" && !event.detail.checked) void unregisterPushDevice();
              setError(false);
              onChange?.();
            } catch {
              setError(true);
              event.target.checked = Boolean(receipt);
            }
          }}
        >
          {t(copy.label)}
        </IonCheckbox>
      </div>
      <p id={meta} className="wellness-privacy-meta" data-state={receipt ? "accepted" : "pending"}>
          {t("Versión {version}", { version: WELLNESS_CONSENT_VERSIONS[scope] })}
          {" · "}
          {receipt ? (
            <time dateTime={receipt.acceptedAt}>
              {t("Aceptado el {date}", { date: formatDateForDisplay(toLocalISODate(new Date(receipt.acceptedAt))) })}
            </time>
          ) : t("Pendiente de aceptación.")}
      </p>
      {error && <p role="alert" className="wellness-privacy-error">{t(SAVE_ERROR)}</p>}
    </div>
  );
}

export function SensitiveDataGate({ actor, onBack, standalone = false, children }: {
  actor: string;
  onBack: () => void;
  standalone?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const gateEnabled = isWellnessConsentGateEnabled();
  const [ready, setReady] = useState(() => !gateEnabled || Boolean(readWellnessConsent("sensitive-data", actor)));
  const [, refresh] = useState(0);
  const hint = useId();
  const receipt = readWellnessConsent("sensitive-data", actor);
  // En desarrollo no se bloquea: el consentimiento legal se exige en producción.
  if (!gateEnabled) return children;
  if (ready && receipt) return children;
  const content = (
    <section className="wellness-privacy-card wellness-privacy-gate">
      {standalone ? <h1>{t("Datos sensibles")}</h1> : <h2>{t("Datos sensibles")}</h2>}
      <DataNotice level={standalone ? 2 : 3} />
      <ConsentChoice scope="sensitive-data" actor={actor} onChange={() => refresh((value) => value + 1)} />
      <div className="wellness-privacy-actions">
        <IonButton
          expand="block"
          disabled={!receipt}
          aria-describedby={receipt ? undefined : hint}
          onClick={() => setReady(true)}
        >
          {t("Continuar")}
        </IonButton>
        {!receipt && <p id={hint} className="wellness-privacy-hint">{t("Marca la casilla para continuar.")}</p>}
        <IonButton fill="clear" onClick={onBack}>{t("Volver")}</IonButton>
      </div>
    </section>
  );
  return standalone ? (
    <Screen>
      <Scroll className="wellness-privacy-scroll">
        <main className="wellness-privacy">{content}</main>
      </Scroll>
      <VitaEntry module="privacy" />
    </Screen>
  ) : content;
}

export function SensitiveDataScreen({ children }: { children: ReactNode }) {
  const { user, navigate } = useApp();
  const actor = wellnessPrivacyActor(user);
  return (
    <SensitiveDataGate key={actor} standalone actor={actor} onBack={() => navigate("home")}>
      {children}
    </SensitiveDataGate>
  );
}

export function WellnessPrivacy() {
  const { user, navigate } = useApp();
  const actor = wellnessPrivacyActor(user);
  const { t, lang } = useI18n();
  const title = useRef<HTMLHeadingElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [, refresh] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const native = Capacitor.isNativePlatform();
  // Android sincroniza con Health Connect: el permiso de Apple Health solo se lee en iPhone.
  const android = Capacitor.getPlatform() === "android";

  useEffect(() => { title.current?.focus(); }, []);

  const update = () => refresh((value) => value + 1);
  const exportData = async () => {
    setExporting(true);
    setStatus("");
    setError("");
    try {
      await downloadWellnessExport(actor);
      if (!native) setStatus(t("Tu archivo JSON está listo."));
    } catch {
      setError(t("No pudimos exportar tus datos. Intenta de nuevo."));
    } finally {
      setExporting(false);
    }
  };

  const deleteData = () => {
    setStatus("");
    setError("");
    try {
      deleteWellnessData(actor);
      wellnessOnboardingService.clearDraft();
      resetWellnessGeneration();
      // AWA-170: desactiva la medición del piloto y descarta los avisos pendientes de envío.
      clearPilotAnalyticsData(sessionUserId(getAccessToken()));
      if (native) void unregisterPushDevice();
      setStatus(t("Se borraron los datos de bienestar de este dispositivo. Tu sesión sigue abierta."));
    } catch {
      setError(t("No pudimos borrar todos tus datos. Intenta de nuevo."));
    } finally {
      update();
    }
  };

  return (
    <Screen>
      <Scroll className="wellness-privacy-scroll">
        <main className="wellness-privacy">
          <header>
            {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
            <h1 ref={title} tabIndex={-1}><ModuleHeading module="privacy">{t("Privacidad y datos")}</ModuleHeading></h1>
          </header>

          <AccountLegalSummary />
          <section className="wellness-privacy-card" data-vita-read="privacy-notice"
            tabIndex={-1} aria-label={t("Privacidad y datos")}>
            <DataNotice level={2} />
          </section>

          <section className="wellness-privacy-card">
            <h2>{t("Consentimientos y permisos")}</h2>
            <p>{t("La app solicita cada permiso cuando eliges usar la función que lo necesita.")}</p>
            {(Object.keys(SCOPES) as WellnessConsentScope[]).filter((scope) => (native || scope !== "notifications") && (!android || scope !== "apple-health")).map((scope) => (
              <div key={scope} className="wellness-privacy-scope">
                <h3>{t(SCOPES[scope].title)}</h3>
                <ConsentChoice scope={scope} actor={actor} onChange={update} />
                {scope === "notifications" && readWellnessConsent(scope, actor) && (
                  <IonButton fill="outline" expand="block" onClick={() => {
                    if (!requireWellnessConsent(scope, actor, update)) return;
                    void registerForPush({ language: lang, onOpenHome: () => navigate("home"), canPrompt: () => Boolean(readWellnessConsent(scope, actor)) });
                  }}>
                    {t("Activar notificaciones")}
                  </IonButton>
                )}
              </div>
            ))}
          </section>

          <PilotAnalyticsConsent context="privacy" />

          <section className="wellness-privacy-card">
            <h2>{t("Tus datos en este dispositivo")}</h2>
            <p>{t("Puedes descargar los registros locales en JSON o borrarlos de este dispositivo. Para datos ya enviados al ERP o a tu profesional, solicita la copia o el borrado a Vita by Antares.")}</p>
            <p>{t("El archivo puede contener información sensible. Guárdalo en un lugar seguro.")}</p>
            <div className="wellness-privacy-actions">
              <IonButton expand="block" disabled={exporting} onClick={() => void exportData()}>
                {t("Exportar mis datos")}
              </IonButton>
              <IonButton expand="block" fill="outline" className="wellness-privacy-delete" onClick={() => setConfirm(true)}>
                {t("Borrar mis datos")}
              </IonButton>
            </div>
            <p role="status" aria-atomic="true">{status}</p>
            {error && <p role="alert" className="wellness-privacy-error">{error}</p>}
          </section>
          <ServerPrivacyRequests key={actor} />
        </main>
      </Scroll>
      <IonAlert
        className="wellness-privacy-alert"
        isOpen={confirm}
        header={t("¿Borrar los datos de bienestar?")}
        message={[
          t("Se borrarán los datos de bienestar de este dispositivo. El registro local conservará tus decisiones de consentimiento y la fecha del borrado. Tu sesión seguirá abierta."),
          // AWA-170: los avisos ya enviados no se borran desde aquí.
          ...(PILOT_ANALYTICS_AVAILABLE ? [t("También se desactivará la medición del piloto y se descartarán los avisos que aún no se enviaron.")] : []),
        ].join(" ")}
        backdropDismiss={false}
        onDidPresent={(event) => {
          const alert = event.target;
          requestAnimationFrame(() => alert.querySelector<HTMLElement>("button.alert-button-role-cancel")?.focus());
        }}
        onDidDismiss={() => setConfirm(false)}
        buttons={[
          { text: t("Cancelar"), role: "cancel" },
          { text: t("Borrar datos"), role: "destructive", handler: deleteData },
        ]}
      />
      <VitaEntry module="privacy" />
    </Screen>
  );
}
