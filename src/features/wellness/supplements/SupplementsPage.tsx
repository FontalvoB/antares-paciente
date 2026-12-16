import { useRef, useState } from "react";
import { IonButton, IonIcon, IonSpinner } from "@ionic/react";
import {
  add,
  checkmark,
  checkmarkCircle,
  cloudOfflineOutline,
  createOutline,
  leafOutline,
  moonOutline,
  notificationsOutline,
  partlySunnyOutline,
  remove,
  shieldCheckmarkOutline,
  sunnyOutline,
} from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { ApiError } from "../../../utils/apiClient";
import { toLocalISODate } from "../../../utils/dates";
import {
  createMedicationRequestId,
  recordMyMedicationDose,
  type MedicationDose,
} from "../../../utils/medicationsApi";
import { success } from "../../../services/haptics";
import { ProgressRing } from "../../../components/ia/ProgressRing";
import capsuleArt from "../../../assets/explore/medications.webp";
import {
  activeSupplements,
  groupByDayPart,
  nextDose,
  pendingCount,
  todayDoses,
  todayProgress,
  weekAdherence,
  type DayPart,
  type TodayDose,
  type WeekDayState,
} from "./supplements-model";
import { HomeActionPage } from "../home/HomeActionPage";
import { useSupplementInsights, useInvalidateMedicationInsights } from "../../../hooks/useMedicationInsights";
import { SupplementInsights } from "./SupplementInsights";
import "./supplements.css";

const DAY_STATE_LABEL: Record<WeekDayState, string> = {
  taken: "Tomado",
  partial: "Tomado en parte",
  missed: "Omitido",
  today: "Hoy",
  none: "Sin registro",
  future: "Pendiente",
};

const DAY_PART: Record<DayPart, { label: string; icon: string }> = {
  morning: { label: "Mañana", icon: sunnyOutline },
  afternoon: { label: "Tarde", icon: partlySunnyOutline },
  night: { label: "Noche", icon: moonOutline },
};

/**
 * Suplementos (P2 · 13, AWA-208): avance de hoy y de la semana, tomas de hoy
 * agrupadas por momento del día y nota de seguridad fija. Vista completa con
 * volver a Inicio (la barra común pone el volver y el SOS); usa la API del
 * módulo de medicamentos. Agregar abre la vista de registro.
 */
export function SupplementsPage() {
  const { t, lang } = useI18n();
  const { showToast, navigate } = useApp();
  const queryClient = useQueryClient();
  const medications = useDailyMedications();
  const capabilities = useMedicationCapabilities();
  const owner = capabilities.owner;
  const canManage = capabilities.canManage;
  const insights = useSupplementInsights(capabilities.enabled ? owner : null);
  const refreshInsights = useInvalidateMedicationInsights();
  const [busy, setBusy] = useState<string | null>(null);
  // Tomas marcadas en esta sesión: solo ellas reciben la animación de check.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const operations = useRef(
    new Map<string, { clientRequestId: string; occurredAt: string }>(),
  );
  const now = new Date();
  const todayKey = toLocalISODate(now);
  const data = medications.data;
  const supplements = data ? activeSupplements(data.treatments) : [];
  const items = data ? todayDoses(data.doses, data.treatments, now) : [];
  const groups = groupByDayPart(items);
  const progress = todayProgress(items);
  const next = nextDose(items);
  const week = data
    ? weekAdherence(
        data.history,
        new Set(supplements.map((item) => item.id)),
        now,
      )
    : null;
  const pending = pendingCount(items);
  const locale = lang === "en" ? "en-US" : "es-CO";
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  const weekdayLong = new Intl.DateTimeFormat(lang, { weekday: "long" });
  const dayNumber = new Intl.DateTimeFormat(lang, { day: "numeric" });
  const todayLabel = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  // Espacios duros: «08:00 p. m.» nunca se parte entre líneas.
  const time = (iso: string) =>
    new Date(iso)
      .toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
      .replace(/\s/g, "\u00a0");

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["medications", "workspace", owner] }),
      refreshInsights(owner),
    ]);

  const take = async (dose: MedicationDose) => {
    if (!owner || busy || !canManage) return;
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
      setFresh((current) => new Set(current).add(dose.id));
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

  const status = ({ dose, state }: TodayDose) => {
    switch (state) {
      case "taken":
        return dose.occurredAt
          ? t("Tomado a las {time}", { time: time(dose.occurredAt) })
          : t("Tomado");
      case "omitted":
        return t("Omitido");
      case "due":
        return t("{time} · Toca ahora", { time: time(dose.scheduledAt) });
      default:
        return time(dose.scheduledAt);
    }
  };

  const row = (item: TodayDose) => {
    const { dose, treatment, state } = item;
    const meta = [
      `${new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(dose.dosage)} ${dose.unit}`,
      treatment?.instructions?.trim() || null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={dose.id} className={`sp-dose is-${state}`}>
        <span className="sp-dose-body">
          <span className="sp-dose-when">{status(item)}</span>
          <strong>{dose.name}</strong>
          <span className="sp-dose-meta">{meta}</span>
        </span>
        {state === "taken" && (
          <span
            className={`sp-dose-end is-taken${fresh.has(dose.id) ? " is-fresh" : ""}`}
          >
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span className="wl-sr-only">{t("Tomado")}</span>
          </span>
        )}
        {state === "omitted" && (
          <span className="sp-dose-end is-omitted" aria-hidden="true">
            <IonIcon icon={remove} />
          </span>
        )}
        {state === "due" && (
          <IonButton
            className={`sp-take${busy === dose.id ? " is-busy" : ""}`}
            data-vita-risk="confirm"
            disabled={!canManage || busy !== null}
            aria-label={t("Tomar {name}", { name: dose.name })}
            onClick={() => void take(dose)}
          >
            {busy === dose.id ? (
              <IonSpinner name="dots" aria-hidden="true" />
            ) : (
              <>
                <IonIcon slot="start" icon={checkmark} aria-hidden="true" />
                {t("Tomar")}
              </>
            )}
          </IonButton>
        )}
        {state === "upcoming" && (
          <span className="sp-dose-end is-upcoming">
            <IonIcon icon={notificationsOutline} aria-hidden="true" />
            <span className="wl-sr-only">{t("Vita te avisa a esa hora")}</span>
          </span>
        )}
      </li>
    );
  };

  const headline =
    progress.total === 0
      ? t("Día sin tomas")
      : pending === 1
        ? t("1 toma pendiente hoy")
        : pending > 1
          ? t("{count} tomas pendientes hoy", { count: String(pending) })
          : progress.taken === progress.total
            ? t("Completaste el día")
            : t("Sin tomas pendientes hoy");
  const subline =
    progress.total === 0
      ? t("Tus suplementos siguen activos.")
      : next?.state === "due"
        ? t("Toca ahora: {name}", { name: next.dose.name })
        : next
          ? t("Siguiente: {name} a las {time}", {
              name: next.dose.name,
              time: time(next.dose.scheduledAt),
            })
          : t("Registraste todas tus tomas de hoy.");

  const empty = Boolean(data) && supplements.length === 0;

  return (
    <HomeActionPage
      kind="supplements"
      titleId="sp-title"
      eyebrow={todayLabel}
      title={t("Suplementos")}
      subtitle={t("Suplementos, péptidos y nutracéuticos")}
    >
      {medications.isLoading && (
        <div className="sp-loading" aria-busy="true" aria-label={t("Cargando")}>
          <div className="sp-skeleton is-hero" />
          <div className="sp-skeleton is-row" />
          <div className="sp-skeleton is-row" />
        </div>
      )}

      {medications.isError && (
        <div className="sp-card sp-error-card" role="status">
          <span className="sp-icon-badge" aria-hidden="true">
            <IonIcon icon={cloudOfflineOutline} />
          </span>
          <p>{t("No pudimos cargar tus suplementos. Inténtalo de nuevo.")}</p>
          <IonButton
            className="sp-ghost"
            fill="clear"
            onClick={() => void refresh()}
          >
            {t("Actualizar")}
          </IonButton>
        </div>
      )}

      {empty && (
        <>
          <section
            className="sp-card sp-welcome"
            aria-labelledby="sp-welcome-title"
          >
            <span className="sp-welcome-art" aria-hidden="true">
              <img src={capsuleArt} alt="" />
            </span>
            <h2 id="sp-welcome-title">{t("Empieza tu rutina")}</h2>
            <p>
              {canManage
                ? t(
                    "Agrega lo que tomas a diario y Vita te recordará cada toma.",
                  )
                : t("Aquí verás tus tomas del día y tu avance de la semana.")}
            </p>
            {canManage && (
              <IonButton
                className="sp-cta"
                onClick={() => navigate("wellness-supplements-new")}
              >
                <IonIcon slot="start" icon={add} aria-hidden="true" />
                {t("Agregar mi primer suplemento")}
              </IonButton>
            )}
          </section>

          {canManage && (
            <section className="sp-how" aria-labelledby="sp-how-title">
              <h2 id="sp-how-title" className="sp-section-title">
                {t("Así funciona")}
              </h2>
              <ol className="sp-steps">
                <li>
                  <span className="sp-icon-badge" aria-hidden="true">
                    <IonIcon icon={createOutline} />
                  </span>
                  <span>{t("Anota el nombre, la dosis y la hora.")}</span>
                </li>
                <li>
                  <span className="sp-icon-badge" aria-hidden="true">
                    <IonIcon icon={notificationsOutline} />
                  </span>
                  <span>{t("Vita te avisa cuando toca cada toma.")}</span>
                </li>
                <li>
                  <span className="sp-icon-badge" aria-hidden="true">
                    <IonIcon icon={checkmark} />
                  </span>
                  <span>
                    {t("Marca cada toma y mira tu avance de la semana.")}
                  </span>
                </li>
              </ol>
            </section>
          )}
        </>
      )}

      {data && !empty && week && (
        <section className="sp-card sp-hero" aria-labelledby="sp-hero-title">
          <div className="sp-hero-top">
            <ProgressRing
              value={progress.total ? progress.taken / progress.total : 0}
              size={88}
              stroke={9}
              label={t("Tomas de hoy")}
              valueText={t("{taken} de {total}", {
                taken: String(progress.taken),
                total: String(progress.total),
              })}
            >
              {progress.total ? (
                <span className="sp-ring-value">
                  <strong>{progress.taken}</strong>
                  <span>/{progress.total}</span>
                </span>
              ) : (
                <IonIcon className="sp-ring-icon" icon={leafOutline} />
              )}
            </ProgressRing>
            <div className="sp-hero-copy" aria-live="polite">
              <h2 id="sp-hero-title">{headline}</h2>
              <p>{subline}</p>
            </div>
          </div>

          <div className="sp-week">
            <div className="sp-week-head">
              <h3>{t("Esta semana")}</h3>
              {week.percent !== null && (
                <span className="sp-week-pill">
                  <span className="wl-sr-only">
                    {t("Adherencia de esta semana")}:{" "}
                  </span>
                  {t("{percent} % tomado", { percent: String(week.percent) })}
                </span>
              )}
            </div>
            <ol className="sp-days">
              {week.days.map((day) => {
                const date = new Date(`${day.date}T12:00:00`);
                const isToday = day.date === todayKey;
                const stateLabel = `${weekdayLong.format(date)}: ${t(DAY_STATE_LABEL[day.state])}`;
                return (
                  <li
                    key={day.date}
                    className={`sp-day is-${day.state}${isToday ? " is-current" : ""}`}
                    aria-label={
                      isToday && day.state !== "today"
                        ? `${t("Hoy")}, ${stateLabel}`
                        : stateLabel
                    }
                  >
                    <span className="sp-day-letter" aria-hidden="true">
                      {weekday.format(date).toUpperCase()}
                    </span>
                    <span className="sp-day-dot" aria-hidden="true">
                      {day.state === "taken" ? (
                        <IonIcon icon={checkmark} />
                      ) : day.state === "missed" ? (
                        <IonIcon icon={remove} />
                      ) : (
                        dayNumber.format(date)
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      {data && !empty && (
        <section className="sp-today" aria-labelledby="sp-today-title">
          <div className="sp-section-head">
            <h2 id="sp-today-title" tabIndex={-1} data-vita-section="supplements" className="sp-section-title">
              {t("Tu rutina de hoy")}
            </h2>
            {canManage && (
              <IonButton
                className="sp-add"
                data-vita-read="navigation"
                fill="clear"
                onClick={() => navigate("wellness-supplements-new")}
                aria-label={t("Agregar suplemento")}
              >
                <IonIcon slot="start" icon={add} aria-hidden="true" />
                {t("Agregar")}
              </IonButton>
            )}
          </div>
          {groups.length ? (
            groups.map((group) => {
              const done = group.items.filter(
                (item) => item.state === "taken" || item.state === "omitted",
              ).length;
              return (
                <section
                  key={group.part}
                  className={`sp-group is-${group.part}`}
                  aria-labelledby={`sp-group-${group.part}`}
                >
                  <h3 id={`sp-group-${group.part}`} className="sp-group-title">
                    <span className="sp-group-icon" aria-hidden="true">
                      <IonIcon icon={DAY_PART[group.part].icon} />
                    </span>
                    {t(DAY_PART[group.part].label)}
                    <span className="sp-group-count">
                      {t("{done} de {total}", {
                        done: String(done),
                        total: String(group.items.length),
                      })}
                    </span>
                  </h3>
                  <ul className="sp-doses">{group.items.map(row)}</ul>
                </section>
              );
            })
          ) : (
            <div className="sp-card sp-quiet">
              <span className="sp-icon-badge" aria-hidden="true">
                <IonIcon icon={leafOutline} />
              </span>
              <p>{t("Hoy no tienes tomas programadas.")}</p>
            </div>
          )}
        </section>
      )}

      {data && !empty && <SupplementInsights state={insights} />}

      <p className="sp-safety" role="note">
        <IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />
        <span>
          {t(
            "Consulta a tu profesional antes de iniciar, cambiar o combinar suplementos o péptidos.",
          )}
        </span>
      </p>
    </HomeActionPage>
  );
}
