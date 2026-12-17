import { useMemo, useState } from "react";
import { IonButton, IonIcon, IonSegment, IonSegmentButton } from "@ionic/react";
import {
  alarmOutline, arrowDownOutline, arrowUpOutline, calendarClearOutline, checkmarkCircle, chevronDownOutline, chevronUpOutline,
  informationCircleOutline, removeOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { MotorWeightEntry, MotorWeightPlanPoint, MotorWeightProgress } from "./motor-weight-api";
import { WeightArt, type WeightArtName } from "./WeightArt";
import { inWeightUnit, toWeightUnit, type WeightUnit } from "./weight-unit";
import "./home-weight-progress.css";

/** Cifras y fechas en el idioma activo, compartidas por todas las secciones. */
export function useWeightFormats(unit: WeightUnit = "kg") {
  const { lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  return useMemo(() => {
    const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const two = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    const signed = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
    const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
    const long = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    const full = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
    // «one» y «signed» reciben kilogramos y escriben en la unidad elegida; «pct» y «whole» no convierten.
    return {
      one: (kg: number) => one.format(toWeightUnit(kg, unit)), two: two.format, whole: whole.format,
      signed: (kg: number) => signed.format(toWeightUnit(kg, unit)), pct: signed.format,
      unit, u: (text: string) => inWeightUnit(text, unit),
      day: (iso: string) => short.format(at(iso)), weekday: (iso: string) => long.format(at(iso)),
      full: (iso: string) => full.format(at(iso)),
    };
  }, [locale, unit]);
}
type Formats = ReturnType<typeof useWeightFormats>;

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** Título de sección con su ilustración. */
function SectionHeading({ id, art, children }: { id: string; art?: WeightArtName; children: string }) {
  return (
    <div className="hm2-wt-heading">
      {art && <WeightArt name={art} size="md" />}
      <h2 id={id} className="hm2-wt-label">{children}</h2>
    </div>
  );
}

/* --------------------------------------------------------------------- Ruta */

/** Del peso inicial a la meta, con el peso de hoy marcado: dónde estás en el camino de un vistazo. */
export function WeightRoad({ start, current, target, fmt }: { start: number; current: number; target: number; fmt: Formats }) {
  const { t } = useI18n();
  if (start === target) return null;
  // Igual para bajar que para subir; pasarse de la meta o retroceder no sale de la pista.
  const share = Math.min(1, Math.max(0, (start - current) / (start - target)));
  const pct = Math.round(share * 100);
  return (
    <div className="hm2-wt-road" role="img"
      aria-label={fmt.u(t("Camino: empezaste en {start} kg, hoy estás en {current} kg y tu meta es {target} kg.", {
        start: fmt.one(start), current: fmt.one(current), target: fmt.one(target),
      }))}>
      <div className="hm2-wt-road-row" aria-hidden="true">
        <div className="hm2-wt-road-track">
          <span className="hm2-wt-road-fill" style={{ width: `${pct}%` }} />
          <span className="hm2-wt-road-now" style={{ left: `${pct}%` }} data-edge={pct < 20 ? "start" : pct > 80 ? "end" : undefined}>
            <span className="hm2-wt-road-now-tag">{t("Hoy")} · {fmt.one(current)}</span>
          </span>
        </div>
        <WeightArt name="goal" size="md" />
      </div>
      <div className="hm2-wt-road-ends" aria-hidden="true">
        <span><small>{t("Al inicio")}</small><strong>{fmt.one(start)}</strong></span>
        <span><small>{t("Meta")}</small><strong>{fmt.one(target)}</strong></span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Resumen */

/** Cuatro cifras que responden "¿cómo voy?": cambio, ritmo, avance y constancia. */
export function WeightStats({ progress, fmt }: { progress: MotorWeightProgress; fmt: Formats }) {
  const { t } = useI18n();
  const { changeKg, changePct, weeklyRateKg, goalProgressPct, remainingKg, weighInWeeksInARow, weighInsLast30Days } = progress;
  const tiles = [
    {
      id: "change", label: t("Cambio total"), art: "scale" as WeightArtName,
      value: changeKg === null ? null : fmt.signed(changeKg), unit: fmt.unit,
      note: changePct === null ? "" : `${fmt.pct(changePct)} %`,
    },
    {
      id: "rate", label: t("Por semana"), art: "pace" as WeightArtName,
      value: weeklyRateKg === null ? null : fmt.signed(weeklyRateKg), unit: fmt.unit,
      note: weeklyRateKg === null ? t("Con 1 semana de pesajes") : "",
    },
    goalProgressPct !== null
      ? {
        id: "goal", label: t("Avance a tu meta"), art: "goal" as WeightArtName,
        value: fmt.whole(goalProgressPct), unit: "%",
        note: remainingKg === null ? "" : fmt.u(t("{value} kg por recorrer", { value: fmt.one(remainingKg) })),
      }
      : {
        id: "goal", label: t("Peso inicial"), art: "scale" as WeightArtName,
        value: fmt.one(progress.startWeightKg), unit: fmt.unit, note: "",
      },
    {
      id: "streak", label: t("Constancia"), art: "chest" as WeightArtName,
      value: fmt.whole(weighInWeeksInARow), unit: t("semanas"),
      note: t("{count} pesajes en 30 días", { count: fmt.whole(weighInsLast30Days) }),
    },
  ];
  return (
    <section className="hm2-wt-section" aria-labelledby="hm2-wt-stats-title">
      <SectionHeading id="hm2-wt-stats-title">{t("Tu progreso")}</SectionHeading>
      <ul className="hm2-wt-stats">
        {tiles.map((tile) => (
          <li key={tile.id} className="hm2-wt-stat" data-empty={tile.value === null || undefined}>
            <WeightArt name={tile.art} size="md" />
            <span className="hm2-wt-stat-label">{tile.label}</span>
            <span className="hm2-wt-stat-value">
              {tile.value ?? "–"}
              {tile.value !== null && <span className="hm2-wt-stat-unit">{tile.unit}</span>}
            </span>
            {tile.note && <span className="hm2-wt-stat-note">{tile.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ Camino */

type Range = "30" | "90" | "all";
const WIDTH = 300;
const HEIGHT = 150;
const PAD = { top: 12, right: 8, bottom: 8, left: 8 };

/** Todo el historial contra la curva del plan, con rango de 30 días, 90 días o todo. */
export function WeightJourney({ progress, fmt }: { progress: MotorWeightProgress; fmt: Formats }) {
  const { t } = useI18n();
  const [range, setRange] = useState<Range>("all");
  const to = dayNumber(progress.todayDate);
  const from = range === "all" ? dayNumber(progress.startDate) : to - Number(range);
  const series = [...progress.entries].reverse().filter((entry) => dayNumber(entry.date) >= from);
  const plan = progress.plan.filter((point) => dayNumber(point.date) >= from && dayNumber(point.date) <= to);

  const values = [...series.map(({ kg }) => kg), ...plan.map(({ kg }) => kg)];
  const dataLo = values.length ? Math.min(...values) : 0;
  const dataHi = values.length ? Math.max(...values) : 0;
  // La meta solo entra en la escala si está cerca de los datos; lejos, aplastaría la línea y la tarjeta de meta ya la cuenta.
  const reach = Math.max(dataHi - dataLo, 2);
  const goal = progress.targetWeightKg;
  const target = goal !== null && goal >= dataLo - reach && goal <= dataHi + reach ? goal : null;
  const lo = target === null ? dataLo : Math.min(dataLo, target);
  const hi = target === null ? dataHi : Math.max(dataHi, target);
  const span = Math.max(hi - lo, 2);
  const floor = (lo + hi) / 2 - span / 2;
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const spanDays = Math.max(to - from, 1);
  const x = (iso: string) => PAD.left + ((dayNumber(iso) - from) / spanDays) * innerW;
  const y = (kg: number) => PAD.top + innerH - ((kg - floor) / span) * innerH;
  const path = (points: Array<{ date: string; kg: number }>) =>
    points.map((point, index) => `${index ? "L" : "M"} ${x(point.date).toFixed(1)} ${y(point.kg).toFixed(1)}`).join(" ");
  const last = series.at(-1);
  const first = series[0];
  const area = series.length > 1 ? `${path(series)} L ${x(series.at(-1)!.date).toFixed(1)} ${HEIGHT} L ${x(series[0].date).toFixed(1)} ${HEIGHT} Z` : "";

  return (
    <section className="hm2-wt-card hm2-wt-journey" aria-labelledby="hm2-wt-journey-title">
      <div className="hm2-wt-card-head">
        <SectionHeading id="hm2-wt-journey-title" art="scale">{t("Tu camino")}</SectionHeading>
        <span className="hm2-wt-card-meta" aria-hidden="true">{fmt.whole(series.length)}</span>
      </div>
      <IonSegment className="hm2-wt-range" value={range} aria-label={t("Periodo del gráfico")}
        onIonChange={(event) => { const next = event.detail.value; if (next === "30" || next === "90" || next === "all") setRange(next); }}>
        <IonSegmentButton value="30"><span>{t("30 días")}</span></IonSegmentButton>
        <IonSegmentButton value="90"><span>{t("90 días")}</span></IonSegmentButton>
        <IonSegmentButton value="all"><span>{t("Todo")}</span></IonSegmentButton>
      </IonSegment>
      {series.length < 2 ? (
        <p className="hm2-wt-fine hm2-wt-journey-empty">
          <WeightArt name="scale" size="lg" dim />
          {series.length === 0 ? t("Aún no hay registros en este periodo.") : t("Con un registro más verás la línea de tu camino.")}
        </p>
      ) : (
        <>
          <div className="hm2-wt-chart" role="img"
            aria-label={fmt.u(t("Gráfico de tu peso: de {first} a {last} kg entre el {from} y el {to}.", {
              first: fmt.one(first.kg), last: fmt.one(last!.kg), from: fmt.day(first.date), to: fmt.day(last!.date),
            }))}>
            <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
              {target !== null && <line className="hm2-wt-chart-goal" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(target)} y2={y(target)} vectorEffect="non-scaling-stroke" />}
              {plan.length > 1 && <path className="hm2-wt-chart-plan" d={path(plan)} vectorEffect="non-scaling-stroke" />}
              {area && <path className="hm2-wt-chart-area" d={area} />}
              <path className="hm2-wt-chart-line" d={path(series)} vectorEffect="non-scaling-stroke" />
            </svg>
            {series.length <= 14 && series.map((entry) => (
              <span key={entry.date} className="hm2-wt-chart-dot" data-last={entry === last || undefined}
                style={{ left: `${(x(entry.date) / WIDTH) * 100}%`, top: `${(y(entry.kg) / HEIGHT) * 100}%` }} />
            ))}
            {series.length > 14 && last && (
              <span className="hm2-wt-chart-dot" data-last style={{ left: `${(x(last.date) / WIDTH) * 100}%`, top: `${(y(last.kg) / HEIGHT) * 100}%` }} />
            )}
            <span className="hm2-wt-chart-y" data-edge="hi" aria-hidden="true">{fmt.one(hi)}</span>
            <span className="hm2-wt-chart-y" data-edge="lo" aria-hidden="true">{fmt.one(lo)}</span>
          </div>
          <div className="hm2-wt-spark-axis" aria-hidden="true">
            <span><strong>{fmt.one(first.kg)}</strong> {fmt.day(first.date)}</span>
            <span><strong>{fmt.one(last!.kg)}</strong> {fmt.day(last!.date)}</span>
          </div>
          <ul className="hm2-wt-legend" aria-hidden="true">
            <li data-key="real">{t("Tu peso")}</li>
            {plan.length > 1 && <li data-key="plan">{t("Lo que espera tu plan")}</li>}
            {target !== null && <li data-key="goal">{fmt.u(t("Tu meta · {value} kg", { value: fmt.one(target) }))}</li>}
          </ul>
        </>
      )}
    </section>
  );
}

/* --------------------------------------------------------------------- Meta */

/**
 * Una sola tarjeta para la meta: peso meta, hitos (cofres) y fecha estimada.
 * Antes eran tres tarjetas y una cuarta que repetía «kg por recorrer» y el cambio total.
 */
export function WeightGoalCard({ progress, fmt }: { progress: MotorWeightProgress; fmt: Formats }) {
  const { t } = useI18n();
  const { targetWeightKg, projectedGoalDate, goalProgressPct, milestones } = progress;
  if (targetWeightKg === null) return null;
  const reached = goalProgressPct === 100;
  return (
    <section className="hm2-wt-card hm2-wt-goalcard" aria-labelledby="hm2-wt-goalcard-title">
      <div className="hm2-wt-card-head">
        <SectionHeading id="hm2-wt-goalcard-title" art="goal">{t("Tu meta")}</SectionHeading>
        <strong className="hm2-wt-goal-range">{fmt.u(t("{value} kg", { value: fmt.one(targetWeightKg) }))}</strong>
      </div>
      {milestones.length > 0 && (
        <ol className="hm2-wt-milestones" aria-label={t("Hitos del camino")}>
          {milestones.map((milestone) => {
            const done = Boolean(milestone.reachedOn);
            const final = milestone.pct === 100;
            return (
              <li key={milestone.pct} data-reached={done ? "" : undefined}>
                <WeightArt name={final ? "goal" : done ? "chestOpen" : "chest"} size="md" dim={!done} />
                <span className="hm2-wt-milestone-pct">{final ? t("Meta") : `${fmt.whole(milestone.pct)} %`}</span>
                <span className="hm2-wt-milestone-note">{milestone.reachedOn ? fmt.day(milestone.reachedOn) : t("Por alcanzar")}</span>
              </li>
            );
          })}
        </ol>
      )}
      {reached && (
        <p className="hm2-wt-goal-line" data-inside="">
          <IonIcon icon={checkmarkCircle} aria-hidden="true" />
          <span>{t("Meta alcanzada")}</span>
        </p>
      )}
      {!reached && (projectedGoalDate ? (
        <div className="hm2-wt-eta">
          <IonIcon icon={calendarClearOutline} aria-hidden="true" />
          <p>
            <small>{t("Fecha estimada")}</small>
            <strong>{fmt.full(projectedGoalDate)}</strong>
          </p>
          <p className="hm2-wt-fine">{t("Es una estimación: cambia con tus registros.")}</p>
        </div>
      ) : (
        <p className="hm2-wt-fine hm2-wt-eta-pending">
          <IonIcon icon={calendarClearOutline} aria-hidden="true" />
          <span>{t("Fecha estimada")}: {t("Se calcula con más pesajes.")}</span>
        </p>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ Semanas */

/**
 * Cambio por semana como columnas: cuánto cambió cada semana, de la más antigua a la
 * más reciente. Cada columna lleva su lectura completa para lectores de pantalla.
 */
export function WeightWeeks({ progress, fmt }: { progress: MotorWeightProgress; fmt: Formats }) {
  const { t } = useI18n();
  const weeks = progress.weeks.slice(-8);
  if (weeks.length < 2) return null;
  const maxAbs = Math.max(0.1, ...weeks.map((week) => Math.abs(week.deltaKg ?? 0)));
  return (
    <section className="hm2-wt-card" aria-labelledby="hm2-wt-weeks-title">
      <SectionHeading id="hm2-wt-weeks-title" art="calendar">{t("Cambio por semana")}</SectionHeading>
      <ol className="hm2-wt-weeks" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.map((week) => {
          const best = week.week === progress.bestWeek;
          const delta = week.deltaKg;
          const label = [
            delta === null
              ? fmt.u(t("Semana {n}: {avg} kg", { n: fmt.whole(week.week), avg: fmt.one(week.avgKg) }))
              : fmt.u(t("Semana {n}: {avg} kg, {delta} kg", { n: fmt.whole(week.week), avg: fmt.one(week.avgKg), delta: fmt.signed(delta) })),
            best ? t("Tu semana con más avance") : "",
          ].filter(Boolean).join(". ");
          return (
            <li key={week.week} data-best={best || undefined} aria-label={label}>
              <span className="hm2-wt-week-delta" aria-hidden="true">
                {best && <WeightArt name="chestOpen" size="sm" />}
                {delta === null ? "–" : fmt.signed(delta)}
              </span>
              <span className="hm2-wt-week-col" aria-hidden="true">
                {delta !== null && (
                  <span data-dir={delta < 0 ? "down" : delta > 0 ? "up" : "flat"}
                    style={{ height: `${delta === 0 ? 4 : Math.max(10, Math.abs(delta) / maxAbs * 100)}%` }} />
                )}
              </span>
              <span className="hm2-wt-week-name" aria-hidden="true">{t("S{n}", { n: fmt.whole(week.week) })}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Nota corta con ícono para avisos que deben quedar a la vista. */
export function WeightNote({ children }: { children: string }) {
  return (
    <p className="hm2-wt-fine hm2-wt-note">
      <IonIcon icon={informationCircleOutline} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/* ---------------------------------------------------------------- Historial */

const PAGE = 6;

/** Cada pesaje con su cambio y de dónde viene, del más reciente al más antiguo. */
export function WeightHistory({ entries, fmt }: { entries: MotorWeightEntry[]; fmt: Formats }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  if (entries.length === 0) return null;
  const shown = expanded ? entries : entries.slice(0, PAGE);
  return (
    <section className="hm2-wt-card" aria-labelledby="hm2-wt-history-title">
      <div className="hm2-wt-card-head">
        <SectionHeading id="hm2-wt-history-title" art="scale">{t("Historial de pesajes")}</SectionHeading>
        <span className="hm2-wt-card-meta">{fmt.whole(entries.length)}</span>
      </div>
      <ul className="hm2-wt-history">
        {shown.map((entry) => (
          <li key={entry.date}>
            <WeightArt name={entry.source === "clinical" ? "team" : "scale"} size="md" />
            <span className="hm2-wt-history-main">
              <strong>{fmt.weekday(entry.date)}</strong>
              <span className="hm2-wt-sr">{entry.source === "clinical" ? t("Registrado por tu equipo de salud") : t("Cierre del día")}</span>
            </span>
            <span className="hm2-wt-history-kg">{fmt.u(t("{value} kg", { value: fmt.one(entry.kg) }))}</span>
            <span className="hm2-wt-history-delta">
              {entry.deltaKg === null ? null : (
                <>
                  <IonIcon icon={entry.deltaKg < 0 ? arrowDownOutline : entry.deltaKg > 0 ? arrowUpOutline : removeOutline} aria-hidden="true" />
                  {fmt.signed(entry.deltaKg)}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      {entries.length > PAGE && (
        <IonButton fill="clear" size="small" className="hm2-wt-more" aria-expanded={expanded ? "true" : "false"} onClick={() => setExpanded((value) => !value)}>
          {expanded ? t("Ver menos") : t("Ver todos los pesajes")}
          <IonIcon slot="end" icon={expanded ? chevronUpOutline : chevronDownOutline} aria-hidden="true" />
        </IonButton>
      )}
    </section>
  );
}

/* ----------------------------------------------------------------- Recordatorio */

/** Aviso amable cuando pasó una semana sin pesarse. No regaña: invita. */
export function WeightNudge({ days, fmt }: { days: number | null; fmt: Formats }) {
  const { t } = useI18n();
  if (days === null || days < 7) return null;
  return (
    <p className="hm2-wt-notice hm2-wt-nudge" role="note">
      <IonIcon icon={alarmOutline} aria-hidden="true" />
      <span>{t("Hace {days} días sin pesarte", { days: fmt.whole(days) })}</span>
    </p>
  );
}

/* ------------------------------------------------------- Solo peso inicial */

/** Los cuatro puntos del camino con el peso de cada uno: sirve desde el primer día, sin pesajes. */
export function WeightStartRoute({ start, target, fmt }: { start: number; target: number; fmt: Formats }) {
  const { t } = useI18n();
  if (start === target) return null;
  return (
    <section className="hm2-wt-card" aria-labelledby="hm2-wt-route-title">
      <SectionHeading id="hm2-wt-route-title" art="chest">{t("Tu ruta, paso a paso")}</SectionHeading>
      <ol className="hm2-wt-milestones">
        {[25, 50, 75, 100].map((pct) => {
          const final = pct === 100;
          return (
            <li key={pct}>
              <WeightArt name={final ? "goal" : "chest"} size="md" dim={!final} />
              <span className="hm2-wt-milestone-pct">{final ? t("Meta") : `${fmt.whole(pct)} %`}</span>
              <span className="hm2-wt-milestone-note">{fmt.u(t("{kg} kg", { kg: fmt.one(start + (target - start) * pct / 100) }))}</span>
            </li>
          );
        })}
      </ol>
      <p className="hm2-wt-fine">{t("Cada cofre se abre cuando tu peso llega a ese punto.")}</p>
    </section>
  );
}

const EXPECTED_DAYS = [28, 91, 182] as const;

/** Qué peso espera el plan en 1, 3 y 6 meses: una referencia del modelo, no una promesa. */
export function WeightPlanExpects({ plan, start, target, today, fmt }: {
  plan: MotorWeightPlanPoint[]; start: number; target: number | null; today: number; fmt: Formats;
}) {
  const { t } = useI18n();
  // Ninguna fila pasa de la meta: después de alcanzarla el plan ya no tiene nada que "esperar".
  const beforeGoal = (kg: number) => target === null || (start > target ? kg >= target : start < target ? kg <= target : true);
  const rows = EXPECTED_DAYS.map((day) => plan.find((point) => point.day === day))
    .filter((point): point is MotorWeightPlanPoint => Boolean(point && point.day > today && beforeGoal(point.kg)));
  if (rows.length === 0) return null;
  const label = (day: number) => day === 28 ? t("En 1 mes") : day === 91 ? t("En 3 meses") : t("En 6 meses");
  return (
    <section className="hm2-wt-card" aria-labelledby="hm2-wt-expects-title">
      <SectionHeading id="hm2-wt-expects-title" art="calendar">{t("Lo que tu plan espera")}</SectionHeading>
      <ul className="hm2-wt-expects">
        {rows.map((point) => {
          const change = point.kg - start;
          return (
            <li key={point.day}>
              <span className="hm2-wt-expects-when"><strong>{label(point.day)}</strong><small>{fmt.day(point.date)}</small></span>
              <span className="hm2-wt-expects-kg">{fmt.u(t("{kg} kg", { kg: fmt.one(point.kg) }))}</span>
              <span className="hm2-wt-week-delta">
                <IonIcon icon={change < 0 ? arrowDownOutline : change > 0 ? arrowUpOutline : removeOutline} aria-hidden="true" />
                <span aria-hidden="true">{fmt.one(Math.abs(change))}</span>
                <span className="hm2-wt-sr">{fmt.u(t("{delta} kg", { delta: fmt.signed(change) }))}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="hm2-wt-fine">{t("Es la referencia de tu plan, no una promesa: tu ritmo real puede variar.")}</p>
    </section>
  );
}

/** Qué se desbloquea con cada pesaje; explica por qué todavía no hay cifras. */
export function WeightUnlocks() {
  const { t } = useI18n();
  const steps: Array<{ art: WeightArtName; title: string; note: string }> = [
    { art: "scale", title: t("Tu cambio total"), note: t("Aparece con tu primer pesaje en el cierre del día.") },
    { art: "pace", title: t("Tu ritmo por semana"), note: t("Se calcula con pesajes de al menos una semana.") },
    { art: "calendar", title: t("Tu fecha estimada"), note: t("Llega cuando ya hay un ritmo real.") },
  ];
  return (
    <section className="hm2-wt-card" aria-labelledby="hm2-wt-unlocks-title">
      <SectionHeading id="hm2-wt-unlocks-title" art="team">{t("Qué verás aquí")}</SectionHeading>
      <ul className="hm2-wt-unlocks">
        {steps.map((step) => (
          <li key={step.title}>
            <WeightArt name={step.art} size="lg" />
            <span className="hm2-wt-unlock-text"><strong>{step.title}</strong><small>{step.note}</small></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
