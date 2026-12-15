import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { arrowDownOutline, arrowUpOutline, cloudOfflineOutline, removeOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { EffectInsights, EffectSeverity, EffectStatus } from "../../../utils/medicationInsightsApi";
import { InsightArt, InsightHeading } from "./InsightArt";
import { useInsightFormats } from "./useInsightFormats";

/** Lo mínimo de la consulta que necesitan estas secciones (cabe con `useQuery`). */
export interface InsightsState<T> { data?: T; isLoading: boolean; isError: boolean; refetch: () => unknown }

const SEVERITY_LABEL: Record<EffectSeverity, string> = { mild: "Leve", moderate: "Moderado", severe: "Intenso" };
const SEVERITY_LEVEL: Record<EffectSeverity, number> = { mild: 1, moderate: 2, severe: 3 };
const STATUS_LABEL: Record<EffectStatus, string> = { open: "Enviado", follow_up: "En seguimiento", resolved: "Resuelto" };

/** Tres barras: cuántas se llenan dice la intensidad sin depender del color. */
function Bars({ severity }: { severity: EffectSeverity }) {
  return <span className="ins-bars" data-level={SEVERITY_LEVEL[severity]} aria-hidden="true"><i /><i /><i /></span>;
}

/* ----------------------------------------------------------------- Resumen */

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
  const trend = data.trend === "more" ? { icon: arrowUpOutline, text: t("Más reportes que en las 2 semanas anteriores") }
    : data.trend === "fewer" ? { icon: arrowDownOutline, text: t("Menos reportes que en las 2 semanas anteriores") }
    : data.trend === "same" ? { icon: removeOutline, text: t("Igual que en las 2 semanas anteriores") } : null;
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
        <InsightArt name="symptoms" size="xl" />
      </div>
      {data.total > 0 && (
        <>
          {trend && (
            <p className="ins-trend">
              <IonIcon icon={trend.icon} aria-hidden="true" />
              <span>{trend.text}</span>
            </p>
          )}
          {data.daysSinceLast !== null && (
            <p className="ins-fine">{t("Último reporte: {when}", { when: fmt.ago(data.daysSinceLast).toLocaleLowerCase() })}</p>
          )}
          {(data.open > 0 || data.followUp > 0 || data.resolved > 0) && (
            <ul className="ins-states" aria-label={t("Estado de tus reportes")}>
              {data.open > 0 && <li data-state="open">{t("{count} enviados", { count: String(data.open) })}</li>}
              {data.followUp > 0 && <li data-state="follow_up">{t("{count} en seguimiento", { count: String(data.followUp) })}</li>}
              {data.resolved > 0 && <li data-state="resolved">{t("{count} resueltos", { count: String(data.resolved) })}</li>}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/* --------------------------------------------------------------- Historial */

function Weeks({ data, fmt }: { data: EffectInsights; fmt: ReturnType<typeof useInsightFormats> }) {
  const { t } = useI18n();
  const max = Math.max(1, ...data.weeks.map((week) => week.count));
  return (
    <section className="ins-card" aria-labelledby="ins-sym-weeks">
      <InsightHeading id="ins-sym-weeks" art="calendar" aside={t("Últimas {count} semanas", { count: String(data.weeks.length) })}>{t("Semana a semana")}</InsightHeading>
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
      <p className="ins-fine">{t("El color es la intensidad más alta de esa semana.")}</p>
    </section>
  );
}

/** Debajo del formulario: patrones y últimos reportes. Nada de esto reemplaza la valoración de tu equipo de salud. */
export function SymptomHistory({ state }: { state: InsightsState<EffectInsights> }) {
  const { t } = useI18n();
  const fmt = useInsightFormats();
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
  const top = data.topSymptoms;
  const topMax = Math.max(1, ...top.map((item) => item.count));
  return (
    <div className="ins-stack">
      {top.length > 0 && (
        <section className="ins-card" aria-labelledby="ins-sym-top">
          <InsightHeading id="ins-sym-top" art="heart" aside={t("Últimos 90 días")}>{t("Lo que más reportas")}</InsightHeading>
          <ul className="ins-rows">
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
        </section>
      )}

      {data.weeks.some((week) => week.count > 0) && <Weeks data={data} fmt={fmt} />}

      {data.treatments.length > 0 && (
        <section className="ins-card" aria-labelledby="ins-sym-treatments">
          <InsightHeading id="ins-sym-treatments" art="capsule">{t("Cerca de tus tratamientos")}</InsightHeading>
          <ul className="ins-rows">
            {data.treatments.map((item) => (
              <li key={item.treatmentId}>
                <span className="ins-row-main"><strong>{item.name}</strong></span>
                <span className="ins-row-side"><span>{item.count === 1 ? t("1 reporte") : t("{count} reportes", { count: String(item.count) })}</span></span>
              </li>
            ))}
          </ul>
          <p className="ins-fine">{t("Es solo la medicina que elegiste al reportar; no significa que sea la causa.")}</p>
        </section>
      )}

      <section className="ins-card" aria-labelledby="ins-sym-recent">
        <InsightHeading id="ins-sym-recent" art="team">{t("Tus últimos reportes")}</InsightHeading>
        <ul className="ins-recent">
          {data.recent.map((item) => (
            <li key={item.id}>
              <div className="ins-recent-head">
                <strong>{item.symptom}</strong>
                <span className="ins-recent-when">{fmt.day(item.occurredAt)}</span>
              </div>
              <div className="ins-recent-meta">
                <span className="ins-recent-severity"><Bars severity={item.severity} />{t(SEVERITY_LABEL[item.severity])}</span>
                <span className="ins-status" data-state={item.status}>{t(STATUS_LABEL[item.status])}</span>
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
      </section>

      <p className="ins-fine ins-disclaimer">{t("Esto es lo que tú has registrado. No es un diagnóstico: tu equipo de salud lo interpreta contigo.")}</p>
    </div>
  );
}
