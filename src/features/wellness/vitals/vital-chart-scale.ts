import { calendarDays, VITAL_WINDOWS } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";

export interface ChartPoint { x: number; y: number }

/**
 * Escala vertical honesta: nunca abarca menos que `minSpan`, así 66 y 67 se ven
 * casi a la misma altura y no como una caída.
 */
export function honestDomain(values: readonly number[], minSpan: number, step: number): [number, number] {
  if (!values.length) return [0, minSpan];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * .08, (minSpan - (max - min)) / 2);
  return [Math.max(0, Math.floor((min - pad) / step) * step), Math.ceil((max + pad) / step) * step];
}

export function domainTicks([low, high]: readonly [number, number], step: number): number[] {
  const size = (high - low) / step > 4 ? step * 2 : step;
  const ticks = [];
  for (let value = high; value >= low; value -= size) ticks.push(value);
  return ticks;
}

/** Curva que pasa por cada lectura sin inventar picos entre ellas (Fritsch–Carlson). */
export function monotoneSegments(points: readonly ChartPoint[]): string[] {
  const n = points.length;
  if (n < 2) return [];
  const slope = (i: number) => (points[i + 1].y - points[i].y) / ((points[i + 1].x - points[i].x) || 1);
  const tangent = points.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === n - 1) return slope(n - 2);
    const before = slope(i - 1), after = slope(i);
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  return points.slice(1).map((to, i) => {
    const from = points[i];
    const third = (to.x - from.x) / 3;
    return `M${from.x} ${from.y}C${from.x + third} ${from.y + tangent[i] * third} ${to.x - third} ${to.y - tangent[i + 1] * third} ${to.x} ${to.y}`;
  });
}

/** Primer período con tres días de datos; si ninguno llega, el más corto con alguno. */
export function firstUsefulWindow(dates: readonly string[], today: string): VitalWindow {
  const within = (days: number) => dates.filter(date => {
    const ago = calendarDays(date, today);
    return ago >= 0 && ago < days;
  }).length;
  return VITAL_WINDOWS.find(days => within(days) >= 3) ?? VITAL_WINDOWS.find(days => within(days) > 0) ?? 7;
}

export interface WeekRange { week: number; low: number; high: number }

/**
 * Resume lecturas apretadas en semanas contadas hacia atrás desde hoy. Solo usa el
 * mínimo y el máximo registrados: no promedia ni rellena semanas sin lecturas.
 */
export function weeklyRanges(points: readonly { date: string; low: number; high: number }[], today: string): WeekRange[] {
  const weeks = new Map<number, WeekRange>();
  for (const { date, low, high } of points) {
    const week = Math.floor(calendarDays(date, today) / 7);
    const range = weeks.get(week);
    weeks.set(week, range
      ? { week, low: Math.min(range.low, low), high: Math.max(range.high, high) }
      : { week, low, high });
  }
  return [...weeks.values()].sort((a, b) => b.week - a.week);
}
