import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { alertCircleOutline, checkmark, cloudOfflineOutline, remove } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { SupplementDayState, SupplementInsights as Insights } from "../../../utils/medicationInsightsApi";
import { InsightArt, InsightHeading } from "../home/InsightArt";
import { useInsightFormats } from "../home/useInsightFormats";
import type { InsightsState } from "../home/SymptomInsights";

const STATE_LABEL: Record<SupplementDayState, string> = {
  taken: "Tomado", partial: "Tomado en parte", missed: "Omitido", today: "Hoy", none: "Sin dato",
};

const mondayIndex = (iso: string) => (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;

/** Constancia, calendario de 28 días y avance por suplemento. Describe lo que se registró; no juzga a nadie. */
export function SupplementInsights({ state }: { state: InsightsState<Insights> }) {
  const { t, lang } = useI18n();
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
        <p>{t("No pudimos cargar tu avance de suplementos.")}</p>
        <IonButton fill="outline" size="small" onClick={() => void state.refetch()}>{t("Reintentar")}</IonButton>
      </div>
    );
  }
  if (data.activeCount === 0) return null;

  const weekday = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-CO", { weekday: "narrow" });
  // 2024-01-01 fue lunes: de ahí salen las iniciales de lunes a domingo.
  const heads = Array.from({ length: 7 }, (_, index) => weekday.format(new Date(2024, 0, 1 + index)).toUpperCase());
  const lead = data.days.length ? mondayIndex(data.days[0].date) : 0;
  const percent = data.last28Days.percent;
  const sinceTaken = (iso: string | null) => {
    if (!iso) return t("Sin tomas registradas");
    const days = Math.max(0, Math.round((new Date(`${data.today}T12:00:00`).getTime() - new Date(iso).getTime()) / 86_400_000));
    return t("Última toma: {when}", { when: fmt.ago(days).toLocaleLowerCase() });
  };

  return (
    <div className="ins-stack">
      <section className="ins-card" aria-labelledby="ins-sup-streak">
        <InsightHeading id="ins-sup-streak" art="chestOpen" aside={t("Últimos 28 días")}>{t("Tu constancia")}</InsightHeading>
        <ul className="ins-stats">
          <li>
            <InsightArt name="chestOpen" size="lg" dim={data.currentStreak === 0} />
            <span className="ins-stat-value">{fmt.whole(data.currentStreak)} <small>{data.currentStreak === 1 ? t("día") : t("días")}</small></span>
            <span className="ins-stat-label">{t("Racha actual")}</span>
            {data.bestStreak > data.currentStreak && <span className="ins-stat-note">{t("Tu mejor: {days}", { days: fmt.whole(data.bestStreak) })}</span>}
          </li>
          <li>
            <InsightArt name="goal" size="lg" dim={percent === null} />
            <span className="ins-stat-value">{percent === null ? "—" : <>{fmt.whole(percent)} <small>%</small></>}</span>
            <span className="ins-stat-label">{t("Tomas hechas")}</span>
            <span className="ins-stat-note">{percent === null ? t("Aparece con tus primeras tomas") : t("De las que registraste")}</span>
          </li>
          <li>
            <InsightArt name="clock" size="lg" dim={data.onTimePercent === null} />
            <span className="ins-stat-value">{data.onTimePercent === null ? "—" : <>{fmt.whole(data.onTimePercent)} <small>%</small></>}</span>
            <span className="ins-stat-label">{t("A tiempo")}</span>
            <span className="ins-stat-note">{t("Dentro de la hora programada")}</span>
          </li>
        </ul>
        {data.last28Days.unrecorded > 0 && (
          <p className="ins-fine">{t("{count} tomas sin registrar no cuentan como omitidas.", { count: String(data.last28Days.unrecorded) })}</p>
        )}
      </section>

      <section className="ins-card" aria-labelledby="ins-sup-calendar">
        <InsightHeading id="ins-sup-calendar" art="calendar">{t("Tu calendario")}</InsightHeading>
        <div className="ins-heat" role="list" aria-label={t("Tomas de los últimos 28 días")}>
          {heads.map((letter, index) => <span key={index} className="ins-heat-head" aria-hidden="true">{letter}</span>)}
          {Array.from({ length: lead }, (_, index) => <span key={`lead-${index}`} className="ins-heat-cell" data-state="pad" aria-hidden="true" />)}
          {data.days.map((day) => {
            const current = day.date === data.today;
            return (
              <span key={day.date} role="listitem" className="ins-heat-cell" data-state={day.state} data-current={current || undefined}
                aria-label={`${fmt.longDay(day.date)}: ${t(STATE_LABEL[day.state])}`}>
                {day.state === "taken" ? <IonIcon icon={checkmark} aria-hidden="true" />
                  : day.state === "partial" ? <span aria-hidden="true" className="ins-heat-half" />
                  : day.state === "missed" ? <IonIcon icon={remove} aria-hidden="true" /> : null}
              </span>
            );
          })}
        </div>
        <ul className="ins-legend" aria-hidden="true">
          {(["taken", "partial", "missed", "none"] as const).map((key) => <li key={key} data-state={key}><i />{t(STATE_LABEL[key])}</li>)}
        </ul>
      </section>

      <section className="ins-card" aria-labelledby="ins-sup-each">
        <InsightHeading id="ins-sup-each" art="supplements">{t("Por suplemento")}</InsightHeading>
        <ul className="ins-rows ins-supplements">
          {data.supplements.map((item) => (
            <li key={item.treatmentId}>
              <span className="ins-row-main">
                <strong>{item.name}</strong>
                <span className="ins-meter" aria-hidden="true"><i style={{ width: `${item.percent ?? 0}%` }} /></span>
                <span className="ins-fine">{sinceTaken(item.lastTakenAt)}</span>
                {item.tracked && (
                  <span className="ins-stock" data-low={item.lowStock || undefined}>
                    {item.lowStock && <IonIcon icon={alertCircleOutline} aria-hidden="true" />}
                    {item.daysRemaining === null ? t("Existencias sin consumo programado")
                      : item.daysRemaining === 0 ? t("Sin existencias para hoy")
                      : item.daysRemaining === 1 ? t("Alcanza para 1 día") : t("Alcanza para {days} días", { days: String(item.daysRemaining) })}
                    {item.expiresOn && <> · {t("Vence {date}", { date: fmt.day(item.expiresOn) })}</>}
                  </span>
                )}
              </span>
              <span className="ins-row-side">
                <strong>{item.percent === null ? "—" : `${fmt.whole(item.percent)} %`}</strong>
                <span className="ins-fine">{item.taken === 1 ? t("1 toma") : t("{count} tomas", { count: String(item.taken) })}</span>
              </span>
            </li>
          ))}
        </ul>
        {data.supplements.some((item) => item.lowStock) && (
          <p className="ins-fine">{t("Cuando quede poco, repón tus existencias desde Medicamentos.")}</p>
        )}
      </section>
    </div>
  );
}
