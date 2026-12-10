import { useRef, useState } from "react";
import {
  IonButton,
  IonContent,
  IonIcon,
  IonModal,
  IonSpinner,
} from "@ionic/react";
import {
  add,
  alertCircleOutline,
  checkmarkCircle,
  close,
  medkit,
  notificationsOutline,
} from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { ApiError } from "../../../utils/apiClient";
import {
  createMedicationRequestId,
  recordMyMedicationDose,
  type MedicationDose,
} from "../../../utils/medicationsApi";
import { success } from "../../../services/haptics";
import { ProgressRing } from "../../../components/ia/ProgressRing";
import supplementPhoto from "../../../assets/home-v2/supplements.webp";
import {
  activeSupplements,
  pendingCount,
  todayDoses,
  weekAdherence,
  type TodayDose,
  type WeekDayState,
} from "./supplements-model";
import { SupplementRegisterSheet } from "./SupplementRegisterSheet";
import "../explore/explore.css";
import "./supplements.css";

interface SupplementsSheetProps {
  isOpen: boolean;
  onDismiss: () => void;
  onPanic: () => void;
}

const DAY_STATE_LABEL: Record<WeekDayState, string> = {
  taken: "Tomado",
  partial: "Tomado en parte",
  missed: "Omitido",
  today: "Hoy",
  none: "Sin registro",
  future: "Pendiente",
};

/**
 * Suplementos (P2 · 13, AWA-208): adherencia de la semana, tomas de hoy con
 * estado y nota de seguridad fija. Se abre como hoja a pantalla completa
 * (sin ruta nueva) y usa la API del módulo de medicamentos.
 */
export function SupplementsSheet({
  isOpen,
  onDismiss,
  onPanic,
}: SupplementsSheetProps) {
  const { t, lang } = useI18n();
  const { showToast } = useApp();
  const queryClient = useQueryClient();
  const medications = useDailyMedications();
  const capabilities = useMedicationCapabilities();
  const owner = capabilities.owner;
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const operations = useRef(
    new Map<string, { clientRequestId: string; occurredAt: string }>(),
  );
  const now = new Date();
  const data = medications.data;
  const supplements = data ? activeSupplements(data.treatments) : [];
  const items = data ? todayDoses(data.doses, data.treatments, now) : [];
  const week = data
    ? weekAdherence(
        data.history,
        new Set(supplements.map((item) => item.id)),
        now,
      )
    : null;
  const pending = pendingCount(items);
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(lang === "en" ? "en-US" : "es-CO", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: ["medications", "workspace", owner],
    });

  const take = async (dose: MedicationDose) => {
    if (!owner || busy || !capabilities.canManage) return;
    // Mismo id de petición en un reintento: el backend no duplica la toma.
    const key = `${dose.id}:${dose.revision}`;
    const operation = operations.current.get(key) ?? {
      clientRequestId: createMedicationRequestId(),
      occurredAt: new Date().toISOString(),
    };
    operations.current.set(key, operation);
    setBusy(dose.id);
    try {
      await recordMyMedicationDose(owner, dose.id, {
        ...operation,
        status: "taken",
        reason: null,
        expectedRevision: dose.revision,
        scheduledAt: dose.scheduledAt,
      });
      success();
      await refresh();
      showToast(t("Toma guardada"), "ok");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        showToast(
          t("El registro cambió. Actualiza e inténtalo de nuevo."),
          "warn",
        );
        void refresh();
      } else {
        showToast(
          t("No pudimos guardar. Reintenta cuando tengas conexión."),
          "warn",
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const row = ({ dose, treatment, state }: TodayDose) => {
    const meta = [
      `${new Intl.NumberFormat(lang).format(dose.dosage)} ${dose.unit}`,
      treatment?.instructions?.trim() || null,
      time(dose.scheduledAt),
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={dose.id} className={`sp-dose is-${state}`}>
        <span className="sp-dose-art" aria-hidden="true">
          <img src={supplementPhoto} alt="" />
        </span>
        <span className="sp-dose-body">
          <strong>{dose.name}</strong>
          <span>{meta}</span>
        </span>
        {state === "taken" && (
          <span className="sp-dose-end is-taken">
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span className="wl-sr-only">{t("Tomado")}</span>
          </span>
        )}
        {state === "omitted" && (
          <span className="sp-dose-end is-omitted">{t("Omitido")}</span>
        )}
        {state === "due" && (
          <IonButton
            size="small"
            className="sp-take"
            disabled={!capabilities.canManage || busy !== null}
            aria-label={t("Tomar {name}", { name: dose.name })}
            onClick={() => void take(dose)}
          >
            {busy === dose.id ? (
              <IonSpinner name="dots" aria-hidden="true" />
            ) : (
              t("Tomar")
            )}
          </IonButton>
        )}
        {state === "upcoming" && (
          <span
            className="sp-dose-end is-upcoming"
            title={t("Vita te avisa a esa hora")}
          >
            <IonIcon icon={notificationsOutline} aria-hidden="true" />
            <span className="wl-sr-only">{t("Vita te avisa a esa hora")}</span>
          </span>
        )}
      </li>
    );
  };

  return (
    <IonModal
      className="hm2-explore-sheet xp-modal sp-modal"
      isOpen={isOpen}
      onDidDismiss={onDismiss}
      aria-labelledby="sp-title"
    >
      <IonContent className="xp-content" fullscreen>
        <div className="xp-inner sp-inner">
          <div className="xp-toolbar">
            <IonButton
              className="xp-close"
              onClick={onDismiss}
              aria-label={t("Cerrar")}
            >
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
            <IonButton
              className="xp-sos"
              data-sos-access
              onClick={onPanic}
              aria-label={t("Abrir SOS de emergencia")}
            >
              <IonIcon slot="start" icon={medkit} aria-hidden="true" />
              SOS
            </IonButton>
          </div>

          <header className="xp-header">
            <h1 id="sp-title">{t("Suplementos")}</h1>
            <p>{t("Suplementos, péptidos y nutracéuticos")}</p>
          </header>

          {medications.isLoading && (
            <div
              className="sp-card sp-skeleton"
              aria-busy="true"
              aria-label={t("Cargando")}
            />
          )}

          {medications.isError && (
            <div className="sp-card" role="status">
              <p>
                {t("No pudimos cargar tus suplementos. Inténtalo de nuevo.")}
              </p>
              <IonButton fill="clear" onClick={() => void refresh()}>
                {t("Actualizar")}
              </IonButton>
            </div>
          )}

          {week && (
            <section
              className="sp-card sp-week"
              aria-labelledby="sp-week-title"
            >
              <ProgressRing
                value={(week.percent ?? 0) / 100}
                size={76}
                stroke={9}
                label={t("Adherencia de esta semana")}
                valueText={
                  week.percent === null
                    ? t("Sin registros")
                    : `${week.percent}%`
                }
              >
                <strong>
                  {week.percent === null ? "—" : `${week.percent} %`}
                </strong>
              </ProgressRing>
              <div className="sp-week-body">
                <h2 id="sp-week-title">{t("Esta semana")}</h2>
                <ol className="sp-days">
                  {week.days.map((day) => {
                    const date = new Date(`${day.date}T12:00:00`);
                    return (
                      <li
                        key={day.date}
                        className={`sp-day is-${day.state}`}
                        aria-label={`${new Intl.DateTimeFormat(lang, { weekday: "long" }).format(date)}: ${t(DAY_STATE_LABEL[day.state])}`}
                      >
                        <span aria-hidden="true">
                          {weekday.format(date).toUpperCase()}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                <p>
                  {pending === 1
                    ? t("1 toma pendiente hoy")
                    : pending > 1
                      ? t("{count} tomas pendientes hoy", {
                          count: String(pending),
                        })
                      : t("Sin tomas pendientes hoy")}
                </p>
              </div>
            </section>
          )}

          {data && capabilities.canManage && (
            <div className="sp-actions">
              <IonButton className="sp-add" onClick={() => setAdding(true)}>
                <IonIcon slot="start" icon={add} aria-hidden="true" />
                {t("Agregar suplemento")}
              </IonButton>
            </div>
          )}

          {data && (
            <section aria-labelledby="sp-today-title">
              <h2 id="sp-today-title" className="sp-section-title">
                {t("Hoy")}
              </h2>
              {items.length ? (
                <ul className="sp-doses">{items.map(row)}</ul>
              ) : (
                <div className="sp-card sp-empty">
                  <span className="sp-dose-art" aria-hidden="true">
                    <img src={supplementPhoto} alt="" />
                  </span>
                  <p>
                    {supplements.length
                      ? t("Hoy no tienes tomas programadas.")
                      : t(
                          "Aún no registras suplementos. Agrega el primero y Vita te recordará cada toma.",
                        )}
                  </p>
                </div>
              )}
            </section>
          )}

          <p className="sp-safety" role="note">
            <IonIcon icon={alertCircleOutline} aria-hidden="true" />
            <span>
              {t(
                "Consulta a tu profesional antes de iniciar, cambiar o combinar suplementos o péptidos.",
              )}
            </span>
          </p>
        </div>
      </IonContent>
      {owner && (
        <SupplementRegisterSheet
          isOpen={adding}
          owner={owner}
          onDismiss={() => setAdding(false)}
          onSaved={async () => {
            setAdding(false);
            await refresh();
          }}
        />
      )}
    </IonModal>
  );
}
