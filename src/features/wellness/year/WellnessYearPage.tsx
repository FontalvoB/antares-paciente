import {
  IonAccordion, IonAccordionGroup, IonButton, IonIcon, IonItem, IonLabel, IonSegment, IonSegmentButton, IonSelect,
  IonSelectOption,
} from "@ionic/react";
import { ModuleHeading } from "../../../components/shell/ModuleHeading";
import { calendarOutline } from "ionicons/icons";
import { useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useMeasurementsCovering } from "../../../hooks/useMyMeasurements";
import { useMyMetricsHistory } from "../../../hooks/useMyMetricsHistory";
import { useI18n } from "../../../i18n/I18nContext";
import { HEALTH_MEASUREMENT_CODES } from "../body/body-measures";
import { bodyDays } from "../body/body-precedence";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { useMotorDay } from "../calendar/useMotorDay";
import { setCloseDayFocus } from "../checkin/close-day-focus";
import { checkinHistory, checkinOwner, subscribeCheckins } from "../checkin/checkin-store";
import { BODY_HISTORY_CODES } from "../home/useHomeBodyWeight";
import { loadPlanSnapshot, loadPlanVersions, localISODate, parseLocalDate, planDay } from "../state/wellness-home-store";
import { bodyMeasurementFormatter, loadUnitPrefs } from "../vitals/unit-prefs";
import { MeasurementCurve } from "./MeasurementCurve";
import { ProgressArt } from "./ProgressArt";
import type { ProgressArtName } from "./ProgressArt";
import { YearCalendar } from "./YearCalendar";
import { buildCalendar, planMilestones, selectRange, summarizeMonth } from "./year-data";
import type { CalendarHistory, Period } from "./year-data";
import "./wellness-year.css";
import { VitaEntry } from "../vita";

const EMPTY_HISTORY: CalendarHistory = {};

export function WellnessYearPage() {
  const { user, navigate } = useApp();
  const { t, lang } = useI18n();
  const reducedMotion = useReducedMotion();
  const locale = lang === "en" ? "en-US" : "es-ES";
  const owner = checkinOwner(user);
  const motor = useMotorDay({ historyDays: 365 });
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const legacy = motor.kind === "legacy";
  const [plan] = useState(loadPlanSnapshot);
  const [versions] = useState(loadPlanVersions);
  const units = useMemo(() => loadUnitPrefs(owner), [owner]);
  const [checkins, setCheckins] = useState(() => ({ owner, history: checkinHistory(owner) }));
  const [period, setPeriod] = useState<Period>("30");
  const [month, setMonth] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const calendar = useRef<HTMLElement>(null);
  const snapshot = remote?.sync;
  const start = legacy ? plan?.startDate ?? "" : snapshot ? remote?.startDate ?? "" : "";
  const today = remote?.todayLocalDate ?? localISODate(new Date());
  // Peso y cintura pasan por la misma regla que Salud (AWA-217): mismas consultas
  // y caché, para que ambas pantallas muestren el mismo número de cada día.
  const account = remote ? motorPlanUserId() : null;
  const measurements = useMeasurementsCovering({ codes: [...HEALTH_MEASUREMENT_CODES], pageSize: 100 });
  const { history: clinical } = useMyMetricsHistory(BODY_HISTORY_CODES, 365, Boolean(account));
  const measured = account ? measurements.items : undefined;
  const realHistory: CalendarHistory = useMemo(() => {
    if (!snapshot) return EMPTY_HISTORY;
    const body = bodyDays({ logs: snapshot.logs, history: account ? clinical : undefined, measurements: measured });
    const weight = new Map(body.weightKg.map(reading => [reading.date, reading.value]));
    const waist = new Map(body.waistCm.map(reading => [reading.date, reading.value]));
    // Solo los días que ya existen: una medida suelta no añade días al calendario.
    return Object.fromEntries(snapshot.logs.map(log => [log.date, {
      ...log, adherence: log.adherence * 100,
      weightKg: weight.get(log.date) ?? log.weightKg, waistCm: waist.get(log.date) ?? log.waistCm,
    }]));
  }, [snapshot, account, clinical, measured]);
  const history = legacy && checkins.owner === owner ? checkins.history : realHistory;

  useEffect(() => {
    const refresh = () => setCheckins({ owner, history: checkinHistory(owner) });
    const unsubscribe = subscribeCheckins(owner, refresh);
    refresh();
    return unsubscribe;
  }, [owner]);

  useEffect(() => title.current?.focus(), []);

  const months = useMemo(() => buildCalendar(start, today, history), [start, today, history]);
  const days = useMemo(() => months.flatMap((item) => item.days), [months]);
  const selectedMonth = months.find(({ id }) => id === month)
    ?? months.find(({ id }) => id === today.slice(0, 7))
    ?? (today < start ? months[0] : months.at(-1));
  const monthId = selectedMonth?.id ?? "";
  const summary = useMemo(() => selectedMonth && summarizeMonth(selectedMonth.days), [selectedMonth]);
  const range = useMemo(() => selectRange(days, period, monthId, today), [days, period, monthId, today]);
  const milestones = useMemo(() => {
    if (!range.length) return [];
    if (snapshot) {
      const dateByDay = new Map(range.map(({ number, date }) => [number, date]));
      return snapshot.events.flatMap((event, index) => {
        const date = dateByDay.get(event.d);
        return date ? [{ date, time: `${date}-${index}`, label: event[lang] }] : [];
      });
    }
    if (!legacy) return [];
    return planMilestones(versions, start, today)
      .filter(({ date }) => date >= range[0].date && date <= range[range.length - 1].date)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [versions, start, today, range, snapshot, legacy, lang]);
  const dayMonth = useMemo(() => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }), [locale]);
  const shortMonth = useMemo(() => new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }), [locale]);
  const monthFormat = useMemo(() => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }), [locale]);
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const emptyValue = t("Sin datos");
  const reachesToday = range.length > 0 && range[range.length - 1].date === today;
  const recordMeasures = () => {
    setCloseDayFocus("weight");
    navigate("wellness-checkin");
  };
  const metrics: { id: string; art: ProgressArtName; label: string; value: string | null; empty?: string }[] = summary ? [
    {
      id: "adherence", art: "adherence", label: t("Adherencia"),
      value: summary.adherence === null ? null
        : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(summary.adherence / 100),
    },
    {
      id: "streak", art: "streak", label: t("Mejor racha"),
      value: summary.longestStreak === 1 ? t("1 día") : t("{count} días", { count: numberFormat.format(summary.longestStreak) }),
    },
    {
      id: "weight", art: "weight", label: t("Peso del mes"),
      value: summary.weight === null ? null : bodyMeasurementFormatter("weight", units, locale, true)(summary.weight),
    },
    {
      id: "waist", art: "waist", label: t("Cintura del mes"),
      value: summary.waist === null ? null : bodyMeasurementFormatter("waist", units, locale, true)(summary.waist),
      empty: t("Sin medir"),
    },
  ] : [];

  return (
    <Screen className="wy-screen">
      <Scroll className="wy-scroll">
        <header className="wy-header">
          {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
          <h1 ref={title} tabIndex={-1}><ModuleHeading module="year">{t("Año 365")}</ModuleHeading></h1>
          {selectedMonth && (
            <IonButton
              className="wy-calendar-link"
              fill="clear"
              aria-label={t("Ver calendario")}
              onClick={() => {
                const selectedDay = selectedMonth.days.find(({ date }) => date === today) ?? selectedMonth.days[0];
                calendar.current?.querySelector<HTMLElement>(`[data-plan-day="${selectedDay.number}"]`)?.focus();
              }}
            >
              <IonIcon slot="icon-only" icon={calendarOutline} aria-hidden="true" />
            </IonButton>
          )}
        </header>

        {summary ? (
          <div className="wy-content">
            <section className="wy-card" aria-labelledby="wy-summary">
              <div className="wy-card-head">
                <h2 id="wy-summary">{t("Resumen mensual")}</h2>
                <IonSelect
                  className="wy-month-select"
                  aria-label={t("Mes del plan")}
                  interface="popover"
                  interfaceOptions={{ animated: !reducedMotion, cssClass: "wy-month-popover" }}
                  value={monthId}
                  selectedText={selectedMonth ? shortMonth.format(parseLocalDate(selectedMonth.days[0].date)!) : undefined}
                  onIonChange={(event) => {
                    setMonth(event.detail.value);
                    setPeriod("month");
                  }}
                >
                  {months.map(({ id, days: monthDays }) => (
                    <IonSelectOption key={id} value={id}>
                      {monthFormat.format(parseLocalDate(monthDays[0].date)!)}
                    </IonSelectOption>
                  ))}
                </IonSelect>
              </div>
              {summary.count ? (
                <>
                  <dl className="wy-metrics" aria-live="polite">
                    {metrics.map((metric) => (
                      <div key={metric.id} data-metric={metric.id} data-empty={metric.value === null || undefined}>
                        <ProgressArt name={metric.art} />
                        <dd>{metric.value ?? metric.empty ?? emptyValue}</dd>
                        <dt>{metric.label}</dt>
                      </div>
                    ))}
                  </dl>
                  <p className="wy-note">{t("Racha: días seguidos con 60 % o más de adherencia.")}</p>
                </>
              ) : <p role="status">{t("Aún no hay cierres registrados en este mes.")}</p>}
            </section>

            <section className="wy-card" aria-labelledby="wy-curves">
              <h2 id="wy-curves">{t("Curvas de peso y cintura")}</h2>
              <IonSegment
                className="wy-period"
                aria-label={t("Período de las curvas")}
                value={period}
                onIonChange={(event) => {
                  const value = event.detail.value;
                  if (value === "7" || value === "30" || value === "90" || value === "month") setPeriod(value);
                }}
              >
                <IonSegmentButton value="7">{t("{count} días", { count: "7" })}</IonSegmentButton>
                <IonSegmentButton value="30">{t("{count} días", { count: "30" })}</IonSegmentButton>
                <IonSegmentButton value="90">{t("{count} días", { count: "90" })}</IonSegmentButton>
                <IonSegmentButton value="month">{t("Mes")}</IonSegmentButton>
              </IonSegment>
              <MeasurementCurve days={range} milestones={milestones} metric="weightKg" units={units}
                onRecord={reachesToday ? recordMeasures : undefined} />
              <MeasurementCurve days={range} milestones={milestones} metric="waistCm" units={units}
                onRecord={reachesToday ? recordMeasures : undefined} />
              {milestones.length > 0 && (
                <IonAccordionGroup className="wy-milestones-group" animated={!reducedMotion}>
                  <IonAccordion value="milestones" toggleIconSlot="end">
                    <IonItem slot="header" lines="none" className="wy-milestones-toggle">
                      <span className="wy-milestone-key" aria-hidden="true" />
                      <IonLabel>{t("Hitos del plan ({count})", { count: numberFormat.format(milestones.length) })}</IonLabel>
                    </IonItem>
                    <ul slot="content" className="wy-milestones" aria-label={t("Hitos del plan")}>
                      {milestones.map((milestone, index) => (
                        <li key={`${milestone.time}-${index}`}>
                          <time dateTime={milestone.date}>{dayMonth.format(parseLocalDate(milestone.date)!)}</time>
                          <span>{"label" in milestone ? String(milestone.label) : t("Cambio de plan")}</span>
                        </li>
                      ))}
                    </ul>
                  </IonAccordion>
                </IonAccordionGroup>
              )}
            </section>

            <section ref={calendar} className="wy-card" aria-labelledby="wy-calendar">
              <h2 id="wy-calendar">{t("Calendario del plan")}</h2>
              <YearCalendar months={months} today={today} initialDay={remote?.today ?? planDay(start)} />
            </section>
          </div>
        ) : (
          <p className="wy-card wy-empty" role="status">{t(motor.kind === "loading" ? "Consultando el plan…" :
            legacy || motor.kind === "unlinked" ? "Tu calendario estará disponible cuando tengas un plan." : "Día del plan no disponible")}</p>
        )}
      </Scroll>
      <VitaEntry module="year" />
    </Screen>
  );
}
