import { memo, useId, useMemo } from "react";
import { IonButton } from "@ionic/react";
import { useI18n } from "../../../i18n/I18nContext";
import { parseLocalDate } from "../state/wellness-home-store";
import { bodyMeasurementFormatter } from "../vitals/unit-prefs";
import type { UnitPrefs } from "../vitals/unit-prefs";
import { ProgressArt } from "./ProgressArt";
import { readings } from "./year-data";
import type { Measurement, PlanDay, planMilestones } from "./year-data";

interface Props {
  days: readonly PlanDay[];
  milestones: ReturnType<typeof planMilestones>;
  metric: Measurement;
  units: UnitPrefs;
  /** Solo cuando el período llega a hoy: lleva al cierre del día con la hoja de medidas abierta. */
  onRecord?: () => void;
}

const WIDTH = 320;
const HEIGHT = 112;
const PAD_X = 8;
const PAD_Y = 14;
/** Rango mínimo del eje (kg o cm): medio kilo no debe verse como un desplome. */
const MIN_SPAN = 1;
/** Un hueco (punteado) es más de tres días sin medir y más del doble del ritmo habitual: la cintura semanal no es un hueco. */
const GAP_DAYS = 3;

export const MeasurementCurve = memo(function MeasurementCurve({ days, milestones, metric, units, onRecord }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-ES";
  const titleId = useId();
  const descId = useId();
  const areaId = useId();
  const points = useMemo(() => readings(days, metric), [days, metric]);
  const weight = metric === "weightKg";
  const title = weight ? t("Peso") : t("Cintura");
  const art = weight ? "weight" : "waist";

  if (!points.length) {
    return (
      <figure className="wy-curve" data-empty="">
        <figcaption>
          <span className="wy-curve-title"><ProgressArt name={art} size={28} />{title}</span>
          {!weight && <span className="wy-optional">{t("Opcional")}</span>}
        </figcaption>
        <div className="wy-curve-empty">
          <svg className="wy-ghost" viewBox={`0 0 ${WIDTH} 44`} aria-hidden="true" focusable="false">
            <path d="M8 14 C 60 12, 90 22, 140 24 S 230 30, 312 34" />
          </svg>
          {onRecord ? (
            <>
              <p>{weight
                ? t("Cuando te peses al cerrar el día, aquí verás cómo cambia.")
                : t("Cuando la midas al cerrar el día, aquí verás cómo cambia. Una vez por semana basta.")}</p>
              <IonButton className="wy-record" fill="clear" size="small" onClick={onRecord}>
                {weight ? t("Anotar peso") : t("Anotar cintura")}
              </IonButton>
            </>
          ) : <p>{t("Sin mediciones en este período.")}</p>}
        </div>
      </figure>
    );
  }

  const first = points[0];
  const last = points[points.length - 1];
  const from = days[0];
  const to = days[days.length - 1];
  const values = points.map(({ value }) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, MIN_SPAN);
  const floor = (low + high) / 2 - span / 2;
  const x = (day: number) => from.number === to.number ? WIDTH / 2 :
    PAD_X + (day - from.number) * (WIDTH - PAD_X * 2) / (to.number - from.number);
  const y = (value: number) => PAD_Y + (floor + span - value) * (HEIGHT - PAD_Y * 2) / span;
  const kind = weight ? "weight" : "waist";
  const format = bodyMeasurementFormatter(kind, units, locale);
  const signed = bodyMeasurementFormatter(kind, units, locale, true);
  const dateFormat = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" });
  const datesByNumber = new Map(days.map(({ date, number }) => [date, number]));
  const markers = [...new Set(milestones.map(({ date }) => datesByNumber.get(date)))]
    .filter((day) => day !== undefined);

  // Tramos continuos y huecos entre ellos.
  const steps = points.slice(1).map((point, index) => point.number - points[index].number).sort((a, b) => a - b);
  const gapDays = Math.max(GAP_DAYS, 2 * (steps[Math.floor(steps.length / 2)] ?? 0));
  const runs: (typeof points)[] = [];
  const gaps: [typeof first, typeof first][] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (!previous || point.number - previous.number > gapDays) {
      if (previous) gaps.push([previous, point]);
      runs.push([point]);
    } else runs[runs.length - 1].push(point);
  });
  const path = (run: typeof points) => run.map(({ number, value }) => `${x(number)},${y(value)}`).join(" ");
  const base = HEIGHT - PAD_Y / 2;
  const area = `M ${x(first.number)},${base} L ${points.map(({ number, value }) => `${x(number)},${y(value)}`).join(" L ")} L ${x(last.number)},${base} Z`;
  const change = last.value - first.value;

  return (
    <figure className="wy-curve">
      <figcaption>
        <span className="wy-curve-title"><ProgressArt name={art} size={28} />{title}</span>
        <span className="wy-curve-figure">
          <strong>{format(last.value)}</strong>
          <small>{points.length > 1
            ? t("{change} desde el {date}", { change: signed(change), date: dateFormat.format(parseLocalDate(first.date)!) })
            : t("Con otra medida verás la tendencia.")}</small>
        </span>
      </figcaption>
      <div className="wy-chart">
        <svg className={`wy-series wy-${metric}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-labelledby={titleId} aria-describedby={descId}>
          <title id={titleId}>{t("Curva de {metric}", { metric: title })}</title>
          <desc id={descId}>
            {t("Mediciones: {count}. Primera: {first}. Última: {last}. Mínima: {min}. Máxima: {max}.", {
              count: new Intl.NumberFormat(locale).format(points.length),
              first: format(first.value),
              last: format(last.value),
              min: format(low),
              max: format(high),
            })}
          </desc>
          <defs>
            <linearGradient id={areaId} x2="0%" y2="100%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g>
            {[PAD_Y, HEIGHT / 2, HEIGHT - PAD_Y].map((guide) => (
              <line key={guide} className="wy-guide" x1={PAD_X} x2={WIDTH - PAD_X} y1={guide} y2={guide} />
            ))}
            {points.length > 1 && <path className="wy-area" d={area} fill={`url(#${areaId})`} />}
            {markers.map((number) => (
              <g key={number} className="wy-marker">
                <line x1={x(number)} x2={x(number)} y1={6} y2={HEIGHT} />
                <circle cx={x(number)} cy={6} r={3} />
              </g>
            ))}
            {gaps.map(([a, b]) => (
              <line key={a.date} className="wy-gap" x1={x(a.number)} y1={y(a.value)} x2={x(b.number)} y2={y(b.value)} />
            ))}
            {runs.map((run) => <polyline key={run[0].date} className="wy-line" points={path(run)} />)}
            {points.map(({ number, value, date }) => (
              <circle key={date} className={date === last.date ? "wy-point wy-last" : "wy-point"}
                cx={x(number)} cy={y(value)} r={date === last.date ? 4.5 : 2.5}>
                <title>{dateFormat.format(parseLocalDate(date)!)} · {format(value)}</title>
              </circle>
            ))}
          </g>
        </svg>
        <span className="wy-plot-max">{format(high)}</span>
        {low !== high && <span className="wy-plot-min">{format(low)}</span>}
        <div className="wy-axis" aria-hidden="true">
          <time dateTime={from.date}>{dateFormat.format(parseLocalDate(from.date)!)}</time>
          {to.date !== from.date && <time dateTime={to.date}>{dateFormat.format(parseLocalDate(to.date)!)}</time>}
        </div>
      </div>
    </figure>
  );
});
