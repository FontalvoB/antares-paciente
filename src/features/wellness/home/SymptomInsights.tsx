import { useState } from "react";
import { IonButton, IonIcon, IonSegment, IonSegmentButton, IonSkeletonText } from "@ionic/react";
import {
  arrowDownOutline,
  arrowUpOutline,
  checkmarkCircleOutline,
  cloudOfflineOutline,
  eyeOutline,
  informationCircleOutline,
  paperPlaneOutline,
  removeOutline,
  timeOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { EffectInsights, EffectMonth, EffectSeverity, EffectStatus } from "../../../utils/medicationInsightsApi";
import { reportSymptoms } from "./home-symptoms";
import { InsightArt, InsightHeading } from "./InsightArt";
import { useInsightFormats } from "./useInsightFormats";

/** Lo mínimo de la consulta que necesitan estas secciones (cabe con `useQuery`). */
export interface InsightsState<T> { data?: T; isLoading: boolean; isError: boolean; refetch: () => unknown }

const SEVERITY_LABEL: Record<EffectSeverity, string> = { mild: "Leve", moderate: "Moderado", severe: "Intenso" };
const SEVERITY_LEVEL: Record<EffectSeverity, number> = { mild: 1, moderate: 2, severe: 3 };
const STATUS_LABEL: Record<EffectStatus, string> = { open: "Enviado", follow_up: "En seguimiento", resolved: "Resuelto" };
const STATUS_ICON: Record<EffectStatus, string> = { open: paperPlaneOutline, follow_up: eyeOutline, resolved: checkmarkCircleOutline };

/** Tres barras: cuántas se llenan dice la intensidad sin depender del color. */
function Bars({ severity }: { severity: EffectSeverity }) {
  return <span className="ins-bars" data-level={SEVERITY_LEVEL[severity]} aria-hidden="true"><i /><i /><i /></span>;
}

/* ----------------------------------------------------------------- Resumen */

/**
 * AWA-246: resumen corto del mes en curso. Solo describe lo registrado; no se
 * muestra si el servidor aún no lo envía o si no hay reportes este mes.
 */
export function SymptomMonth({ month }: { month?: EffectMonth }) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
  if (!month || month.reports <= 0) return null;
  const top = month.topSymptoms.slice(0, 3);
  const compare = month.reports > month.previousReports ? "Más que el mes pasado a esta altura"
    : month.reports < month.previousReports ? "Menos que el mes pasado a esta altura"
    : "Igual que el mes pasado a esta altura";
  return (
    <div className="ins-month" role="group" aria-labelledby="ins-sym-month">
      <h3 id="ins-sym-month" className="ins-subtitle">{t("Este mes")}</h3>
      <p className="ins-fine">
        {t(month.reports === 1 ? "1 reporte" : "{count} reportes", { count: fmt.whole(month.reports) })}
        {" · "}
        {t(month.days === 1 ? "1 día con síntomas" : "{count} días con síntomas", { count: fmt.whole(month.days) })}
        {month.severe > 0 && <>{" · "}{t(month.severe === 1 ? "1 intenso" : "{count} intensos", { count: fmt.whole(month.severe) })}</>}
      </p>
      {top.length > 0 && (
        <p className="ins-fine">{t("Lo más frecuente: {list}", { list: top.join(", ") })}</p>
      )}
      <p className="ins-fine">{t(compare)}</p>
    </div>
  );
}

/** Arriba del formulario: cuántos reportes hay, si van a más o a menos y cómo van los seguimientos. */
export function SymptomOverview({ state }: { state: InsightsState<EffectInsights> }) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
  const data = state.data;
  if (state.isLoading) {
    return (
      <div className="ins-card" aria-busy="true">
        <IonSkeletonText animated className="ins-skel ins-skel-line" />
        <IonSkeletonText animated className="ins-skel ins-skel-big" />
      </div>
    );
  }
  // Si el resumen no llega, el formulario sigue siendo lo importante: no se muestra un error en lugar del resumen.
  if (!data) return null;
  // La frase completa queda para lectores de pantalla; a la vista basta la flecha y una palabra.
  const trend = data.trend === "more" ? { icon: arrowUpOutline, short: t("Más que antes"), text: t("Más reportes que en las 2 semanas anteriores") }
    : data.trend === "fewer" ? { icon: arrowDownOutline, short: t("Menos que antes"), text: t("Menos reportes que en las 2 semanas anteriores") }
    : data.trend === "same" ? { icon: removeOutline, short: t("Igual que antes"), text: t("Igual que en las 2 semanas anteriores") } : null;
  const states = (["open", "follow_up", "resolved"] as const)
    .map((state) => ({ state, count: state === "open" ? data.open : state === "follow_up" ? data.followUp : data.resolved }))
    .filter(({ count }) => count > 0);
  const STATE_TEXT: Record<EffectStatus, string> = { open: "{count} enviados", follow_up: "{count} en seguimiento", resolved: "{count} resueltos" };
  return (
    <section className="ins-card ins-hero" aria-labelledby="ins-sym-hero">
      <div className="ins-hero-top">
        <div className="ins-hero-copy">
          <h2 id="ins-sym-hero" className="ins-title">{data.total === 0 ? t("Aún no tienes reportes") : t("Tus reportes")}</h2>
          {data.total === 0 ? (
            <p className="ins-fine">{t("Cuando sientas algo, cuéntalo aquí. Con el tiempo verás cómo evoluciona.")}</p>
          ) : (
            <p className="ins-big">
              <strong>{fmt.whole(data.last30Days)}</strong>
              <span>{data.last30Days === 1 ? t("reporte en 30 días") : t("reportes en 30 días")}</span>
            </p>
          )}
        </div>
        <InsightArt name="symptoms" size="lg" />
      </div>
      {data.total > 0 && (trend || data.daysSinceLast !== null) && (
        <p className="ins-chips">
          {trend && (
            <span className="ins-chip" data-trend={data.trend}>
              <IonIcon icon={trend.icon} aria-hidden="true" />
              <span aria-hidden="true">{trend.short}</span>
              <span className="ins-sr">{trend.text}</span>
            </span>
          )}
          {data.daysSinceLast !== null && (
            <span className="ins-chip">
              <IonIcon icon={timeOutline} aria-hidden="true" />
              <span aria-hidden="true">{fmt.ago(data.daysSinceLast)}</span>
              <span className="ins-sr">{t("Último reporte: {when}", { when: fmt.ago(data.daysSinceLast).toLocaleLowerCase() })}</span>
            </span>
          )}
        </p>
      )}
      <SymptomMonth month={data.month} />
      {data.total > 0 && states.length > 0 && (
        <ul className="ins-states" aria-label={t("Estado de tus reportes")}>
          {states.map(({ state, count }) => (
            <li key={state} data-state={state}>
              <IonIcon icon={STATUS_ICON[state]} aria-hidden="true" />
              <span>{t(STATE_TEXT[state], { count: String(count) })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* --------------------------------------------------------------- Historial */

type HistoryTab = "recent" | "top" | "weeks";
const HISTORY_TABS: { value: HistoryTab; label: string }[] = [
  { value: "recent", label: "Recientes" },
  { value: "top", label: "Frecuentes" },
  { value: "weeks", label: "Por semana" },
];

/** Nota corta con ícono para los avisos que deben quedar a la vista. */
function Fine({ children }: { children: string }) {
  return (
    <p className="ins-fine ins-fine-icon">
      <IonIcon icon={informationCircleOutline} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function Weeks({ data, fmt }: { data: EffectInsights; fmt: ReturnType<typeof useInsightFormats> }) {
  const { t } = useI18n();
  const max = Math.max(1, ...data.weeks.map((week) => week.count));
  return (
    <>
      <ol className="ins-weeks">
        {data.weeks.map((week, index) => {
          const label = week.count === 0
            ? t("Semana del {date}: sin reportes", { date: fmt.day(week.from) })
            : t("Semana del {date}: {count} reportes, intensidad máxima {severity}", {
                date: fmt.day(week.from), count: String(week.count), severity: t(SEVERITY_LABEL[week.peak ?? "mild"]).toLocaleLowerCase(),
              });
          return (
            <li key={week.from} aria-label={label}>
              <span className="ins-week-count" aria-hidden="true">{week.count > 0 ? week.count : ""}</span>
              <span className="ins-week-bar" aria-hidden="true" data-level={week.peak ? SEVERITY_LEVEL[week.peak] : undefined}
                style={{ height: week.count === 0 ? "4px" : `${Math.max(14, Math.round((week.count / max) * 100))}%` }} />
              <span className="ins-week-date" aria-hidden="true">{index % 2 === 0 ? fmt.day(week.from) : ""}</span>
            </li>
          );
        })}
      </ol>
      <ul className="ins-legend" aria-hidden="true">
        {(["mild", "moderate", "severe"] as const).map((severity) => (
          <li key={severity} data-level={SEVERITY_LEVEL[severity]}><i />{t(SEVERITY_LABEL[severity])}</li>
        ))}
      </ul>
    </>
  );
}

function Recent({ data, fmt }: { data: EffectInsights; fmt: ReturnType<typeof useInsightFormats> }) {
  const { t } = useI18n();
  return (
    <>
      <ul className="ins-recent">
        {data.recent.map((item) => (
          <li key={item.id}>
            <div className="ins-recent-head">
              <strong>{reportSymptoms(item)}</strong>
              <span className="ins-recent-when">{fmt.day(item.occurredAt)}</span>
            </div>
            <div className="ins-recent-meta">
              <span className="ins-recent-severity"><Bars severity={item.severity} />{t(SEVERITY_LABEL[item.severity])}</span>
              <span className="ins-status" data-state={item.status}>
                <IonIcon icon={STATUS_ICON[item.status]} aria-hidden="true" />{t(STATUS_LABEL[item.status])}
              </span>
              {item.treatmentName && <span className="ins-recent-treatment">{item.treatmentName}</span>}
            </div>
            {item.teamNote && (
              <p className="ins-team-note">
                <InsightArt name="team" size="sm" />
                <span><strong>{t("Tu equipo")}:</strong> {item.teamNote}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
      {data.truncated && <p className="ins-fine">{t("Mostramos tus 100 reportes más recientes.")}</p>}
    </>
  );
}

function Top({ data }: { data: EffectInsights }) {
  const { t } = useI18n();
  const top = data.topSymptoms;
  const topMax = Math.max(1, ...top.map((item) => item.count));
  return (
    <>
      {top.length > 0 && (
        <ul className="ins-rows" aria-label={t("Lo que más reportas")}>
          {top.map((item) => (
            <li key={item.symptom}>
              <span className="ins-row-main">
                <strong>{item.symptom}</strong>
                <span className="ins-meter" aria-hidden="true"><i style={{ width: `${Math.round((item.count / topMax) * 100)}%` }} /></span>
              </span>
              <span className="ins-row-side">
                <span>{item.count === 1 ? t("1 vez") : t("{count} veces", { count: String(item.count) })}</span>
                <span className="ins-row-peak"><Bars severity={item.peakSeverity} />
                  <span className="ins-sr">{t("Intensidad máxima: {severity}", { severity: t(SEVERITY_LABEL[item.peakSeverity]).toLocaleLowerCase() })}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data.treatments.length > 0 && (
        <div className="ins-sub" role="group" aria-labelledby="ins-sym-treatments">
          <h3 id="ins-sym-treatments" className="ins-subtitle">
            <InsightArt name="capsule" size="sm" />{t("Cerca de tus tratamientos")}
          </h3>
          <ul className="ins-rows">
            {data.treatments.map((item) => (
              <li key={item.treatmentId}>
                <span className="ins-row-main"><strong>{item.name}</strong></span>
                <span className="ins-row-side"><span>{item.count === 1 ? t("1 reporte") : t("{count} reportes", { count: String(item.count) })}</span></span>
              </li>
            ))}
          </ul>
          {/* Sin esta línea, «Semaglutida · 6 reportes» se leería como una causa. */}
          <Fine>{t("Elegirlo al reportar no significa que sea la causa.")}</Fine>
        </div>
      )}
    </>
  );
}

/**
 * Debajo del formulario: un solo bloque con pestañas (recientes, frecuentes, por semana)
 * en vez de cuatro tarjetas seguidas. Nada de esto reemplaza la valoración de tu equipo de salud.
 */
export function SymptomHistory({ state }: { state: InsightsState<EffectInsights> }) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
  const [tab, setTab] = useState<HistoryTab>("recent");
  const data = state.data;
  if (state.isLoading) {
    return (
      <div className="ins-card" aria-busy="true">
        <IonSkeletonText animated className="ins-skel ins-skel-line" />
        <IonSkeletonText animated className="ins-skel ins-skel-chart" />
      </div>
    );
  }
  if (state.isError || !data) {
    return (
      <div className="ins-card ins-notice" role="status">
        <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
        <p>{t("No pudimos cargar tu historial de reportes.")}</p>
        <IonButton fill="outline" size="small" onClick={() => void state.refetch()}>{t("Reintentar")}</IonButton>
      </div>
    );
  }
  if (data.total === 0) return null;
  const tabs = HISTORY_TABS.filter(({ value }) =>
    value === "recent" ? data.recent.length > 0
      : value === "top" ? data.topSymptoms.length > 0 || data.treatments.length > 0
      : data.weeks.some((week) => week.count > 0));
  const current = tabs.find(({ value }) => value === tab)?.value ?? tabs[0]?.value;
  return (
    <section className="ins-card ins-history" aria-labelledby="ins-sym-history">
      <InsightHeading id="ins-sym-history" art="calendar">{t("Tu historial")}</InsightHeading>
      {tabs.length > 1 && (
        <IonSegment className="ins-tabs" value={current} aria-label={t("Tu historial")}
          onIonChange={(event) => setTab(String(event.detail.value) as HistoryTab)}>
          {tabs.map(({ value, label }) => (
            <IonSegmentButton key={value} value={value}><span>{t(label)}</span></IonSegmentButton>
          ))}
        </IonSegment>
      )}
      <div className="ins-panel" role="region" aria-label={t(tabs.find(({ value }) => value === current)?.label ?? "Tu historial")}>
        {current === "recent" && <Recent data={data} fmt={fmt} />}
        {current === "top" && <Top data={data} />}
        {current === "weeks" && <Weeks data={data} fmt={fmt} />}
      </div>
      <Fine>{t("No es un diagnóstico: tu equipo de salud lo interpreta contigo.")}</Fine>
    </section>
  );
}
