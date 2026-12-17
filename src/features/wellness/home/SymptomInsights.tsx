import { useState } from "react";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import {
  addOutline,
  arrowDownOutline,
  arrowUpOutline,
  checkmarkCircleOutline,
  cloudOfflineOutline,
  eyeOutline,
  informationCircleOutline,
  paperPlaneOutline,
  removeOutline,
  repeatOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { EffectInsights, EffectSeverity, EffectStatus } from "../../../utils/medicationInsightsApi";
import { reportSymptoms } from "./home-symptoms";
import { InsightArt, InsightHeading } from "./InsightArt";
import { useInsightFormats } from "./useInsightFormats";

/** Lo mínimo de la consulta que necesitan estas secciones (cabe con `useQuery`). */
export interface InsightsState<T> { data?: T; isLoading: boolean; isError: boolean; refetch: () => unknown }

type Formats = ReturnType<typeof useInsightFormats>;

const SEVERITY_LABEL: Record<EffectSeverity, string> = { mild: "Leve", moderate: "Moderado", severe: "Intenso" };
const SEVERITY_LEVEL: Record<EffectSeverity, number> = { mild: 1, moderate: 2, severe: 3 };
const STATUS_LABEL: Record<EffectStatus, string> = { open: "Enviado", follow_up: "En seguimiento", resolved: "Resuelto" };
const STATUS_ICON: Record<EffectStatus, string> = { open: paperPlaneOutline, follow_up: eyeOutline, resolved: checkmarkCircleOutline };
const STATE_TEXT: Record<EffectStatus, string> = { open: "{count} enviados", follow_up: "{count} en seguimiento", resolved: "{count} resueltos" };
/** Recientes visibles antes de «Ver todos». */
const RECENT_PREVIEW = 4;
/** Filas de «Lo que más reportas». */
const TOP_ROWS = 5;

/** Tres barras: cuántas se llenan dice la intensidad sin depender del color. */
function Bars({ severity }: { severity: EffectSeverity }) {
  return <span className="ins-bars" data-level={SEVERITY_LEVEL[severity]} aria-hidden="true"><i /><i /><i /></span>;
}

/** Nota corta con ícono para los avisos que deben quedar a la vista. */
function Fine({ children }: { children: string }) {
  return (
    <p className="ins-fine ins-fine-icon">
      <IonIcon icon={informationCircleOutline} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/* ------------------------------------------------------ Encabezado del mes */

type Cell = { key: string; value: string; label: string; kind?: "words" };

/**
 * AWA-237: el resumen del mes vive solo aquí, en el encabezado de Reportes.
 * Pequeño y variado: cuatro cifras en una fila (con texto grande pasan a 2×2),
 * una línea que compara con el mes pasado, otra con lo más frecuente y el estado
 * de los reportes. Solo describe lo registrado. Si el servidor aún no manda el
 * mes, usa los 30 días y la tendencia de dos semanas que ya mandaba.
 */
export function SymptomMonth({ data }: { data: EffectInsights }) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
  const month = data.month && data.month.reports > 0 ? data.month : null;
  const last: Cell | null = data.daysSinceLast === null ? null
    : { key: "last", value: fmt.ago(data.daysSinceLast), label: t("Último"), kind: "words" };
  const cells: Cell[] = month ? [
    { key: "reports", value: fmt.whole(month.reports), label: t(month.reports === 1 ? "Reporte" : "Reportes") },
    { key: "days", value: fmt.whole(month.days), label: t(month.days === 1 ? "Día con síntomas" : "Días con síntomas") },
    { key: "severe", value: fmt.whole(month.severe), label: t(month.severe === 1 ? "Intenso" : "Intensos") },
  ] : [
    { key: "30d", value: fmt.whole(data.last30Days), label: t("En 30 días") },
    { key: "total", value: fmt.whole(data.total), label: t("En total") },
  ];
  if (last) cells.push(last);

  const direction = month
    ? month.reports > month.previousReports ? "more" : month.reports < month.previousReports ? "fewer" : "same"
    : data.trend;
  const compare = !direction ? null : month
    ? { more: "Más que el mes pasado a esta altura", fewer: "Menos que el mes pasado a esta altura", same: "Igual que el mes pasado a esta altura" }[direction]
    : { more: "Más reportes que en las 2 semanas anteriores", fewer: "Menos reportes que en las 2 semanas anteriores", same: "Igual que en las 2 semanas anteriores" }[direction];
  const top = (month ? month.topSymptoms : data.topSymptoms.map(({ symptom }) => symptom)).slice(0, 2);
  const states = (["open", "follow_up", "resolved"] as const)
    .map((state) => ({ state, count: state === "open" ? data.open : state === "follow_up" ? data.followUp : data.resolved }))
    .filter(({ count }) => count > 0);
  return (
    <section className="ins-month" aria-labelledby="ins-sym-month">
      <h2 id="ins-sym-month" className="ins-month-title">
        {month ? t("Tu mes de {month}", { month: fmt.month(month.from) }) : t("Tus reportes")}
      </h2>
      <ul className="ins-month-cells" data-count={cells.length}>
        {cells.map((cell) => (
          <li key={cell.key} data-kind={cell.kind}>
            <strong>{cell.value}</strong>
            <span>{cell.label}</span>
          </li>
        ))}
      </ul>
      {(compare || top.length > 0) && (
        <ul className="ins-month-lines">
          {compare && direction && (
            <li data-trend={direction}>
              <IonIcon icon={direction === "more" ? arrowUpOutline : direction === "fewer" ? arrowDownOutline : removeOutline} aria-hidden="true" />
              <span>{t(compare)}</span>
            </li>
          )}
          {top.length > 0 && (
            <li>
              <IonIcon icon={repeatOutline} aria-hidden="true" />
              <span>{t("Lo más frecuente: {list}", { list: top.join(", ") })}</span>
            </li>
          )}
        </ul>
      )}
      {states.length > 0 && (
        <ul className="ins-states" aria-label={t("Estado de tus reportes")}>
          {states.map(({ state, count }) => (
            <li key={state} data-state={state}>
              <IonIcon icon={STATUS_ICON[state]} aria-hidden="true" />
              <span>{t(STATE_TEXT[state], { count: fmt.whole(count) })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Gráficas */

/**
 * Una barra por semana. Alto = reportes; color = la intensidad más fuerte de
 * esa semana (también en la leyenda y en el texto de cada barra). El eje solo
 * marca el inicio y «Esta semana» para no amontonar fechas.
 */
function Weeks({ data, fmt }: { data: EffectInsights; fmt: Formats }) {
  const { t } = useI18n();
  const max = Math.max(1, ...data.weeks.map((week) => week.count));
  const total = data.weeks.reduce((sum, week) => sum + week.count, 0);
  const first = data.weeks[0];
  return (
    <section className="ins-card" aria-labelledby="ins-sym-weeks">
      <InsightHeading id="ins-sym-weeks" art="calendar">{t("Por semana")}</InsightHeading>
      <p className="ins-fine">
        {t(total === 1 ? "1 reporte en las últimas {weeks} semanas" : "{count} reportes en las últimas {weeks} semanas", {
          count: fmt.whole(total), weeks: fmt.whole(data.weeks.length),
        })}
      </p>
      <div className="ins-chart">
        <ol className="ins-weeks" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.weeks.length)}, minmax(0, 1fr))` }}>
          {data.weeks.map((week, index) => {
            const current = index === data.weeks.length - 1;
            const label = week.count === 0
              ? t("Semana del {date}: sin reportes", { date: fmt.day(week.from) })
              : t("Semana del {date}: {count} reportes, intensidad máxima {severity}", {
                  date: fmt.day(week.from), count: String(week.count), severity: t(SEVERITY_LABEL[week.peak ?? "mild"]).toLocaleLowerCase(),
                });
            return (
              <li key={week.from} aria-label={label} data-current={current || undefined}>
                <span className="ins-week-count" aria-hidden="true">{week.count > 0 ? fmt.whole(week.count) : ""}</span>
                <span className="ins-week-bar" aria-hidden="true" data-level={week.peak ? SEVERITY_LEVEL[week.peak] : undefined}
                  data-empty={week.count === 0 || undefined}
                  style={week.count === 0 ? undefined : { height: `${Math.max(12, Math.round((week.count / max) * 100))}%` }} />
              </li>
            );
          })}
        </ol>
        <p className="ins-axis" aria-hidden="true">
          <span>{first ? fmt.day(first.from) : ""}</span>
          <span>{t("Esta semana")}</span>
        </p>
      </div>
      <ul className="ins-legend" aria-label={t("Color de cada barra: la intensidad más fuerte de la semana")}>
        {(["mild", "moderate", "severe"] as const).map((severity) => (
          <li key={severity} data-level={SEVERITY_LEVEL[severity]}><i aria-hidden="true" />{t(SEVERITY_LABEL[severity])}</li>
        ))}
      </ul>
    </section>
  );
}

/** Cada barra es la parte de tus reportes en la que aparece el síntoma. */
function Top({ data, fmt }: { data: EffectInsights; fmt: Formats }) {
  const { t } = useI18n();
  const top = data.topSymptoms.slice(0, TOP_ROWS);
  const base = Math.max(1, data.total, ...top.map((item) => item.count));
  return (
    <section className="ins-card" aria-labelledby="ins-sym-top">
      <InsightHeading id="ins-sym-top" art="symptoms">{t("Lo que más reportas")}</InsightHeading>
      {top.length > 0 && (
        <>
          <ul className="ins-rows">
            {top.map((item) => (
              <li key={item.symptom}>
                <span className="ins-row-main">
                  <strong>{item.symptom}</strong>
                  <span className="ins-meter" aria-hidden="true"><i style={{ width: `${Math.max(4, Math.round((item.count / base) * 100))}%` }} /></span>
                </span>
                <span className="ins-row-side">
                  <strong>{item.count === 1 ? t("1 vez") : t("{count} veces", { count: fmt.whole(item.count) })}</strong>
                  <span className="ins-row-peak"><Bars severity={item.peakSeverity} />{t(SEVERITY_LABEL[item.peakSeverity])}
                    <span className="ins-sr">{t("Intensidad máxima: {severity}", { severity: t(SEVERITY_LABEL[item.peakSeverity]).toLocaleLowerCase() })}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="ins-fine">{t("La barra muestra en cuántos de tus {count} reportes aparece.", { count: fmt.whole(data.total) })}</p>
        </>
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
                <span className="ins-row-side"><span>{item.count === 1 ? t("1 reporte") : t("{count} reportes", { count: fmt.whole(item.count) })}</span></span>
              </li>
            ))}
          </ul>
          {/* Sin esta línea, «Semaglutida · 6 reportes» se leería como una causa. */}
          <Fine>{t("Elegirlo al reportar no significa que sea la causa.")}</Fine>
        </div>
      )}
    </section>
  );
}

function Recent({ data, fmt }: { data: EffectInsights; fmt: Formats }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const items = all ? data.recent : data.recent.slice(0, RECENT_PREVIEW);
  const hidden = data.recent.length - items.length;
  return (
    <section className="ins-card" aria-labelledby="ins-sym-recent">
      <InsightHeading id="ins-sym-recent" art="team">{t("Recientes")}</InsightHeading>
      <ul className="ins-recent">
        {items.map((item) => (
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
      {hidden > 0 && (
        <IonButton fill="clear" size="small" className="ins-more" onClick={() => setAll(true)}>
          {t("Ver todos ({count})", { count: fmt.whole(data.recent.length) })}
        </IonButton>
      )}
      {all && data.truncated && <p className="ins-fine">{t("Mostramos tus 100 reportes más recientes.")}</p>}
    </section>
  );
}

/* ------------------------------------------------------- Pestaña Reportes */

/**
 * Pestaña «Reportes» (AWA-237): arriba el resumen del mes y debajo las
 * gráficas y los reportes, cada uno con su título, sin pestañas anidadas.
 * Nada de esto reemplaza la valoración del equipo de salud.
 */
export function SymptomReports({ state, onRegister }: {
  state: InsightsState<EffectInsights>;
  /** Lleva a la pestaña «Registrar» (acción del estado vacío). */
  onRegister: () => void;
}) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
  const data = state.data;
  if (state.isLoading) {
    return (
      <div className="ins-stack" aria-busy="true" aria-label={t("Cargando…")}>
        <div className="ins-month">
          <IonSkeletonText animated className="ins-skel ins-skel-line" />
          <IonSkeletonText animated className="ins-skel ins-skel-big" />
        </div>
        <div className="ins-card"><IonSkeletonText animated className="ins-skel ins-skel-chart" /></div>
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
  if (data.total === 0) {
    return (
      <section className="ins-empty" aria-labelledby="ins-sym-empty">
        <InsightArt name="symptoms" size="xl" />
        <h2 id="ins-sym-empty" className="ins-title">{t("Aún no tienes reportes")}</h2>
        <p className="ins-fine">{t("Cuando sientas algo, cuéntalo aquí. Con el tiempo verás cómo evoluciona.")}</p>
        <IonButton size="small" className="ins-empty-cta" onClick={onRegister}>
          <IonIcon icon={addOutline} slot="start" aria-hidden="true" />{t("Registrar un síntoma")}
        </IonButton>
      </section>
    );
  }
  const hasWeeks = data.weeks.some((week) => week.count > 0);
  const hasTop = data.topSymptoms.length > 0 || data.treatments.length > 0;
  return (
    <div className="ins-stack">
      <SymptomMonth data={data} />
      {hasWeeks && <Weeks data={data} fmt={fmt} />}
      {hasTop && <Top data={data} fmt={fmt} />}
      {data.recent.length > 0 && <Recent data={data} fmt={fmt} />}
      <div className="ins-disclaimer">
        <Fine>{t("No es un diagnóstico: tu equipo de salud lo interpreta contigo.")}</Fine>
      </div>
    </div>
  );
}
