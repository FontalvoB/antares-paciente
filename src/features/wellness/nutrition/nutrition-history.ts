/**
 * Historial de Nutrición derivado del diario local (`diet-store`): calendario de
 * adherencia de 5 semanas, resumen (adherencia, racha, registros) y paginación
 * local. No hay endpoint de historial (decisión del orquestador, D3).
 */
import { localISODate, parseLocalDate } from "../state/wellness-home-store";
import { MEAL_IDS } from "./meal-catalog";

export const HISTORY_WEEKS = 5;
export const HISTORY_PAGE_SIZE = 30;
/** Un día cuenta como cumplido con ≥ 60 % de comidas (mismo umbral que el modo simplificado). */
export const DAY_DONE_RATIO = 0.6;

export interface AdherenceCell {
  date: string;
  /** Comidas registradas (0–4); coincide con el nivel de color. */
  meals: number;
  isToday: boolean;
  isFuture: boolean;
  /** Antes del inicio del plan: se muestra pero no cuenta. */
  beforeStart: boolean;
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Rejilla lunes→domingo de las últimas `weeks` semanas que termina en la semana actual. */
export function adherenceGrid(
  meals: Record<string, number>,
  today: Date,
  startDate: string,
  weeks = HISTORY_WEEKS,
): AdherenceCell[][] {
  const mondayOffset = (today.getDay() + 6) % 7;
  const first = addDays(today, -mondayOffset - (weeks - 1) * 7);
  const todayIso = localISODate(today);
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = localISODate(addDays(first, week * 7 + weekday));
      return {
        date,
        meals: Math.min(MEAL_IDS.length, meals[date] ?? 0),
        isToday: date === todayIso,
        isFuture: date > todayIso,
        beforeStart: date < startDate,
      };
    }),
  );
}

export interface HistorySummary {
  /** % de comidas registradas sobre las esperadas en la ventana (0–100). */
  adherencePct: number;
  /** Días seguidos cumplidos hasta hoy (hoy cuenta solo si ya está cumplido). */
  streakDays: number;
  /** Registros totales del diario. */
  entries: number;
}

export function historySummary(
  cells: AdherenceCell[][],
  meals: Record<string, number>,
  today: Date,
): HistorySummary {
  const counted = cells
    .flat()
    .filter((cell) => !cell.isFuture && !cell.beforeStart);
  const expected = counted.length * MEAL_IDS.length;
  const logged = counted.reduce((sum, cell) => sum + cell.meals, 0);
  const done = (date: string) =>
    (meals[date] ?? 0) / MEAL_IDS.length >= DAY_DONE_RATIO;
  let streak = 0;
  let cursor = done(localISODate(today)) ? today : addDays(today, -1);
  while (done(localISODate(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return {
    adherencePct: expected ? Math.round((logged / expected) * 100) : 0,
    streakDays: streak,
    entries: Object.values(meals).reduce((sum, value) => sum + value, 0),
  };
}

/** Fecha local legible para filas y etiquetas accesibles (nunca pasa por t()). */
export function formatEntryDate(
  date: string,
  locale: string,
  style: "short" | "long" = "short",
) {
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString(
    locale,
    style === "short"
      ? { weekday: "short", day: "numeric" }
      : { weekday: "long", day: "numeric", month: "long" },
  );
}
