import { animate, motion } from "framer-motion";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { springs, strokeTransition } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { domainTicks, honestDomain, monotoneSegments } from "./vital-chart-scale";
import { shortDate } from "./vitals-format";
import { calendarDays } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";

const HEIGHT = 196;
const TOP = 14;
const BOTTOM = 30;
const LEFT = 10;
const RIGHT = 38;
/** La franja del borde pertenece al gesto de volver de iOS. */
const EDGE = 24;

export interface TrendPoint {
  date: string;
  value: number;
  /** Mínimo y máximo del día cuando hubo más de una lectura. */
  low: number;
  high: number;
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

export function VitalTrendChart({ points, days, today, locale, minSpan, step, label, selected, onSelect }: {
  /** Todas las lecturas, en orden. La ventana solo mueve la cámara. */
  points: readonly TrendPoint[];
  days: VitalWindow;
  today: string;
  locale: string;
  minSpan: number;
  step: number;
  label: string;
  selected: string | null;
  onSelect: (date: string | null) => void;
}) {
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const clip = useId();
  const pointer = useRef<number | null>(null);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => { if (node.clientWidth) setWidth(node.clientWidth); };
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
  const domain = useMemo(
    () => honestDomain(visible.flatMap(point => [point.low, point.high]), minSpan, step),
    [visible, minSpan, step],
  );
  const [span, low, high] = useSprung([days - 1, domain[0], domain[1]], reducedMotion);

  const right = width - RIGHT;
  const floor = HEIGHT - BOTTOM;
  const xAgo = (ago: number) => right - (right - LEFT) * ago / span;
  const x = (date: string) => xAgo(calendarDays(date, today));
  const y = (value: number) => floor - (floor - TOP) * (value - low) / ((high - low) || 1);

  const placed = points.map(point => ({ ...point, cx: x(point.date), cy: y(point.value) }));
  const segments = monotoneSegments(placed.map(point => ({ x: point.cx, y: point.cy })));
  // Un hueco largo sin lecturas se dibuja tenue: no hubo mediciones que unir.
  const gap = Math.max(2, days / 10);
  const bridged = (i: number) => calendarDays(points[i].date, points[i + 1].date) > gap;
  // Con muchas lecturas manda el trazo; con pocas, cada punto.
  const dense = visible.length > 12;
  const radius = dense ? 2.5 : 5;
  const active = placed.find(point => point.date === selected);
  const last = placed.at(-1);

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
    <div ref={box} className="wv-trend-chart" data-no-pager data-scrubbing={active ? "" : undefined}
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
      <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={label}>
        <defs>
          <clipPath id={clip}>
            <motion.rect key={reducedMotion ? "still" : "draw"} x="0" y="0" height={HEIGHT}
              initial={reducedMotion ? false : { width: 0 }} animate={{ width: width - RIGHT + 14 }}
              transition={reducedMotion ? { duration: 0 } : strokeTransition} />
          </clipPath>
        </defs>
        <g className="wv-tc-grid">
          {domainTicks(domain, step).map(value => (
            <g key={value} transform={`translate(0 ${y(value)})`}>
              <line x1="0" x2={right + 8} />
              <text x={width} dy=".35em" textAnchor="end">{value}</text>
            </g>
          ))}
        </g>
        <g className="wv-tc-days">
          {ticks.map(({ ago, text }) => {
            const at = xAgo(ago);
            return at > -1 && (
              <text key={`${days}:${ago}`} x={Math.max(0, at)} y={HEIGHT - 6}
                textAnchor={at < 18 ? "start" : "middle"}>{text}</text>
            );
          })}
          <text className="is-today" x={right} y={HEIGHT - 6} textAnchor="middle">{t("Hoy")}</text>
        </g>
        <g clipPath={`url(#${clip})`}>
          <path className="wv-tc-bridge" d={segments.filter((_, i) => bridged(i)).join("")} />
          <path className="wv-tc-line" d={segments.filter((_, i) => !bridged(i)).join("")} />
          {placed.map(point => point.high > point.low && (
            <line key={`r${point.date}`} className="wv-tc-range" x1={point.cx} x2={point.cx} y1={y(point.high)} y2={y(point.low)} />
          ))}
          {placed.map(point => (
            <circle key={point.date} className={dense ? "wv-tc-dot is-dense" : "wv-tc-dot"} cx={point.cx} cy={point.cy} r={radius} />
          ))}
          {last && !active && <circle className="wv-tc-last" cx={last.cx} cy={last.cy} r={6} />}
        </g>
        {active && (
          <g className="wv-tc-cursor">
            <line x1={active.cx} x2={active.cx} y1={TOP - 10} y2={floor} />
            <circle cx={active.cx} cy={active.cy} r={8} />
          </g>
        )}
      </svg>
    </div>
  );
}
