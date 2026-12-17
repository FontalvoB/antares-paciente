import { animate, motion } from "framer-motion";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { springs, strokeTransition } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { domainTicks, honestDomain, monotoneSegments, weeklyRanges } from "./vital-chart-scale";
import type { VitalChartSpec } from "./vital-metrics-ui";
import { shortDate } from "./vitals-format";
import { calendarDays } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";

const HEIGHT = 224;
const TOP = 20;
const BOTTOM = 30;
const LEFT = 10;
const RIGHT = 38;
/** Los totales llegan a cinco cifras: «10.000». */
const RIGHT_WIDE = 50;
/** La franja del borde pertenece al gesto de volver de iOS. */
const EDGE = 24;
/** Con más lecturas que estas, 90 días se leen por semana; el dedo sigue dando cada registro. */
const CROWDED = 12;
const CAPSULE = 14;

export interface TrendMark {
  value: number;
  /** Mínimo y máximo del día cuando hubo más de una lectura. */
  low: number;
  high: number;
}
export interface TrendPoint {
  date: string;
  /** Una marca por serie: presión tiene dos, sistólica y diastólica. */
  marks: readonly TrendMark[];
}

/** Barra apoyada en la base: solo redondea arriba. */
function barPath(x: number, top: number, width: number, floor: number) {
  const height = Math.max(3, floor - top);
  const radius = Math.min(width / 2, 9, height);
  return `M${x} ${floor}v${radius - height}q0 ${-radius} ${radius} ${-radius}h${width - 2 * radius}q${radius} 0 ${radius} ${radius}V${floor}Z`;
}

/** Valores animados con resorte: un cambio a mitad de camino sigue desde donde va. */
function useSprung(target: readonly number[], still: boolean) {
  const [current, setCurrent] = useState(target);
  const live = useRef(target);
  const key = target.join();
  useEffect(() => {
    const to = key.split(",").map(Number);
    const from = live.current;
    if (still || from.join() === key) {
      live.current = to;
      setCurrent(to);
      return;
    }
    const run = animate(0, 1, {
      ...springs.default,
      onUpdate: progress => {
        live.current = from.map((value, i) => value + (to[i] - value) * progress);
        setCurrent(live.current);
      },
      onComplete: () => { live.current = to; setCurrent(to); },
    });
    return () => run.stop();
  }, [key, still]);
  return current;
}

export function VitalTrendChart({ points, days, today, locale, spec, label, print, selected, onSelect }: {
  /** Todas las lecturas, en orden. La ventana solo mueve la cámara. */
  points: readonly TrendPoint[];
  days: VitalWindow;
  today: string;
  locale: string;
  spec: VitalChartSpec;
  label: string;
  /** Cifra del eje, con el formato de la medición. */
  print: (value: number) => string;
  selected: string | null;
  onSelect: (date: string | null) => void;
}) {
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 340, height: HEIGHT });
  const id = useId();
  const clip = `${id}-clip`, ink = `${id}-ink`, glow = `${id}-glow`, pill = `${id}-pill`, fade = `${id}-fade`;
  const pointer = useRef<number | null>(null);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => { if (node.clientWidth) setSize({ width: node.clientWidth, height: node.clientHeight || HEIGHT }); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const visible = useMemo(() => points.filter(point => {
    const ago = calendarDays(point.date, today);
    return ago >= 0 && ago < days;
  }), [points, days, today]);
  const { domain, step } = useMemo(
    () => honestDomain(visible.flatMap(({ marks }) => marks.flatMap(mark => [mark.low, mark.high])), spec),
    [visible, spec],
  );
  const bars = spec.kind === "bars", pair = spec.kind === "pair";
  const [span, low, high] = useSprung([days - 1, domain[0], domain[1]], reducedMotion);

  const floor = height - BOTTOM;
  // Las barras ocupan su carril completo; los demás trazos se apoyan en el punto.
  const gutter = width - (bars ? RIGHT_WIDE : RIGHT);
  const slot = bars ? gutter / (span + 1) : (gutter - LEFT) / span;
  const right = bars ? gutter - slot / 2 : gutter;
  const xAgo = (ago: number) => right - slot * ago;
  const x = (date: string) => xAgo(calendarDays(date, today));
  const y = (value: number) => floor - (floor - TOP) * (value - low) / ((high - low) || 1);

  const placed = points.map(point => ({ ...point, cx: x(point.date), cys: point.marks.map(mark => y(mark.value)) }));
  const segments = spec.kind === "line" ? monotoneSegments(placed.map(point => ({ x: point.cx, y: point.cys[0] }))) : [];
  // Un hueco largo sin lecturas se dibuja tenue: no hubo mediciones que unir.
  const gap = Math.max(2, days / 10);
  const bridged = (i: number) => calendarDays(points[i].date, points[i + 1].date) > gap;
  const last = placed.at(-1);
  // Con muchas lecturas manda el trazo; con pocas, cada punto.
  const dense = visible.length > CROWDED;
  // Un total del día no se resume: cada barra sigue siendo un día.
  const weekly = dense && days === 90 && !bars;
  const weeks = weekly ? (visible[0]?.marks ?? []).flatMap((_, series) =>
    weeklyRanges(visible.map(({ date, marks }) => ({ date, ...marks[series] })), today).map(range => ({ ...range, series }))) : [];
  // En esta vista el eje cuenta semanas: cada una ocupa su carril.
  const lane = (week: number) => xAgo(week * 7 + 3);
  const lanes = weekly ? Array.from({ length: 13 }, (_, week) => week) : [];
  const lastX = last && weekly ? lane(Math.floor(calendarDays(last.date, today) / 7)) : last?.cx ?? 0;
  const thick = bars ? Math.min(30, Math.max(1.5, slot * .64)) : Math.min(14, Math.max(6, slot * .62));
  const area = segments.length
    ? `${segments.map((segment, i) => i ? segment.slice(segment.indexOf("C")) : segment).join("")}L${placed.at(-1)!.cx} ${floor}L${placed[0].cx} ${floor}Z`
    : "";
  const active = placed.find(point => point.date === selected);

  const anchor = (at: number) => at < 18 ? "start" : "middle";
  const ticks = (days === 7 ? [6, 5, 4, 3, 2, 1] : days === 30 ? [29, 15] : [89, 45]).map(ago => ({
    ago,
    text: shortDate(Date.parse(today) - ago * 86_400_000, locale, days === 7 ? ["weekday"] : ["day", "month"]),
  }));

  function pick(clientX: number) {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const at = clientX - left;
    let best: string | null = null;
    let distance = Infinity;
    for (const point of visible) {
      const d = Math.abs(x(point.date) - at);
      if (d < distance) { distance = d; best = point.date; }
    }
    if (best && best !== selected) {
      haptics.selection();
      onSelect(best);
    }
  }

  function release(event: PointerEvent) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    onSelect(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!move || !visible.length) return;
    event.preventDefault();
    const index = selected ? visible.findIndex(point => point.date === selected) : visible.length - 1;
    const next = visible[Math.max(0, Math.min(visible.length - 1, index + (selected ? move : Math.min(0, move))))];
    onSelect(next.date);
  }

  return (
    <div ref={box} className="wv-trend-chart" data-no-pager data-kind={spec.kind} data-scrubbing={active ? "" : undefined} data-weekly={weekly ? "" : undefined}
      tabIndex={0} role="group" aria-label={t("Recorre la gráfica con las flechas")}
      onKeyDown={onKeyDown} onBlur={() => onSelect(null)}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || event.clientX < EDGE) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        pick(event.clientX);
      }}
      onPointerMove={event => { if (pointer.current === event.pointerId) pick(event.clientX); }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        <defs>
          <clipPath id={clip}>
            <motion.rect key={reducedMotion ? "still" : "draw"} x="0" y="0" height={height}
              initial={reducedMotion ? false : { width: 0 }} animate={{ width: gutter + 14 }}
              transition={reducedMotion ? { duration: 0 } : strokeTransition} />
          </clipPath>
          {/* Lo reciente pesa más: el trazo gana color hacia hoy. */}
          <linearGradient id={ink} gradientUnits="userSpaceOnUse" x1={LEFT} x2={right} y1="0" y2="0">
            <stop className="wv-tc-ink-from" offset="0" /><stop className="wv-tc-ink-to" offset="1" />
          </linearGradient>
          <linearGradient id={glow} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={floor}>
            <stop className="wv-tc-glow-from" offset="0" /><stop className="wv-tc-glow-to" offset="1" />
          </linearGradient>
          {/* El relleno se disuelve al llegar a la última lectura, sin corte vertical. */}
          <linearGradient id={`${fade}-ramp`} gradientUnits="userSpaceOnUse" x1={(last?.cx ?? right) - 44} x2={last?.cx ?? right} y1="0" y2="0">
            <stop className="wv-tc-fade-from" offset="0" /><stop className="wv-tc-fade-to" offset="1" />
          </linearGradient>
          <mask id={fade} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            <rect width={width} height={height} fill={`url(#${fade}-ramp)`} />
          </mask>
          <linearGradient id={pill} x1="0" x2="0" y1="0" y2="1">
            <stop className="wv-tc-ink-to" offset="0" /><stop className="wv-tc-ink-from" offset="1" />
          </linearGradient>
        </defs>
        <g className="wv-tc-grid">
          {domainTicks(domain, step).map(value => (
            <g key={value} transform={`translate(0 ${y(value)})`}>
              <line x1="0" x2={gutter + 4} />
              <text x={width} dy=".35em" textAnchor="end">{print(value)}</text>
            </g>
          ))}
        </g>
        <g className="wv-tc-days">
          {ticks.map(({ ago, text }) => {
            const at = xAgo(ago);
            return at > -1 && (
              <text key={`${days}:${ago}`} x={Math.max(0, at)} y={height - 6}
                textAnchor={anchor(at)}>{text}</text>
            );
          })}
          <text className="is-today" x={right} y={height - 6} textAnchor="middle">{t("Hoy")}</text>
        </g>
        {weekly && <text className="wv-tc-key" x="0" y="8">{t("Mínimo y máximo por semana")}</text>}
        <g className="wv-tc-lanes" clipPath={`url(#${clip})`}>
          {lanes.map(week => (
            <rect key={`l${week}`} className="wv-tc-lane" rx={CAPSULE / 2} width={CAPSULE}
              x={lane(week) - CAPSULE / 2} y={TOP} height={floor - TOP} />
          ))}
        </g>
        <g className="wv-tc-weeks" clipPath={`url(#${clip})`}>
          {weeks.map(({ week, low: least, high: most, series }) => {
            // Los extremos caen justo en el mínimo y el máximo; una sola lectura es un punto.
            const tall = Math.max(CAPSULE, y(least) - y(most));
            return (
              <rect key={`${series}:${week}`} className={series ? "is-second" : undefined} fill={series ? undefined : `url(#${pill})`} rx={CAPSULE / 2} width={CAPSULE}
                x={lane(week) - CAPSULE / 2} y={(y(least) + y(most) - tall) / 2} height={tall} />
            );
          })}
        </g>
        <g className="wv-tc-daily" clipPath={`url(#${clip})`}>
          <path className="wv-tc-area" d={area} fill={`url(#${glow})`} mask={`url(#${fade})`} />
          <path className="wv-tc-bridge" d={segments.filter((_, i) => bridged(i)).join("")} />
          <path className="wv-tc-line" stroke={`url(#${ink})`} d={segments.filter((_, i) => !bridged(i)).join("")} />
          {bars && placed.map(point => (
            <path key={point.date} className="wv-tc-bar" fill={point === last ? undefined : `url(#${pill})`}
              data-active={point === active ? "" : undefined}
              d={barPath(point.cx - thick / 2, point.cys[0], thick, floor)} />
          ))}
          {pair && placed.map(point => (
            <g key={point.date} className="wv-tc-pair" data-active={point === active ? "" : undefined}>
              {/* Una cápsula une las dos cifras de la misma toma. */}
              <rect x={point.cx - thick / 2} width={thick} rx={thick / 2}
                y={point.cys[0] - thick / 2} height={Math.max(thick, point.cys[1] - point.cys[0] + thick)} />
              <circle cx={point.cx} cy={point.cys[1]} r={thick / 2} className="is-second" />
              <circle cx={point.cx} cy={point.cys[0]} r={thick / 2} />
            </g>
          ))}
          {spec.kind === "line" && placed.map(({ date, cx, marks: [mark] }) => mark.high > mark.low && (
            <line key={`r${date}`} className="wv-tc-range" x1={cx} x2={cx} y1={y(mark.high)} y2={y(mark.low)} />
          ))}
          {spec.kind === "line" && !dense && placed.map(point => (
            <circle key={point.date} className="wv-tc-dot" cx={point.cx} cy={point.cys[0]} r={5} fill={`url(#${ink})`} />
          ))}
        </g>
        {/* Al recorrer las semanas aparecen las lecturas de verdad. */}
        {weekly && (
          <g className="wv-tc-detail">
            {placed.map(point => point.cys.map((cy, series) => (
              <circle key={`${series}${point.date}`} className={series ? "is-second" : undefined} cx={point.cx} cy={cy} r={2.5} />
            )))}
          </g>
        )}
        {last && !active && spec.kind === "line" && (
          <g className="wv-tc-last">
            <circle className="wv-tc-halo" cx={lastX} cy={last.cys[0]} r={15} />
            <circle cx={lastX} cy={last.cys[0]} r={7.5} />
          </g>
        )}
        {active && (
          <g className="wv-tc-cursor">
            <line x1={active.cx} x2={active.cx} y1={TOP - 10} y2={bars ? Math.max(TOP - 10, active.cys[0] - 4) : floor} />
            {!bars && active.cys.map((cy, series) => <circle key={series} className={series ? "is-second" : undefined} cx={active.cx} cy={cy} r={8} />)}
          </g>
        )}
      </svg>
    </div>
  );
}
