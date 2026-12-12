import { MEAL_IDS } from "./meal-catalog";
import type { MealId } from "./meal-catalog";

/** Horario por defecto cuando el plan del equipo no trae `mealTiming`. */
export const DEFAULT_MEAL_TIMES: Record<MealId, string> = {
  breakfast: "07:00",
  lunch: "12:00",
  snack: "15:30",
  dinner: "19:00",
};

const TIME = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;

/**
 * Lee el horario general del plan («07:00, 12:00, 15:30, 19:00»). Solo se usa
 * si trae exactamente una hora por comida, en orden; si no, el horario por defecto.
 */
export function parseMealTiming(raw?: string | null): Record<MealId, string> {
  const found = [...(raw ?? "").matchAll(TIME)].map(
    ([, h, m]) => `${h.padStart(2, "0")}:${m}`,
  );
  const ordered = found.every(
    (time, index) => index === 0 || time > found[index - 1],
  );
  if (found.length !== MEAL_IDS.length || !ordered) return DEFAULT_MEAL_TIMES;
  return Object.fromEntries(
    MEAL_IDS.map((id, index) => [id, found[index]]),
  ) as Record<MealId, string>;
}

const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/**
 * Comida que toca ahora: la última pendiente cuya hora ya llegó (con 30 min de
 * margen antes); si ninguna llegó, la primera pendiente. Una comida saltada
 * no bloquea la siguiente: a las 12:30 sin desayuno, toca el almuerzo.
 */
export function pickNowMeal<T extends { id: MealId }>(
  meals: readonly T[],
  isEaten: (id: MealId) => boolean,
  now: Date,
  times: Record<MealId, string>,
): T | undefined {
  const current = now.getHours() * 60 + now.getMinutes() + 30;
  const pending = meals.filter((meal) => !isEaten(meal.id));
  const arrived = pending.filter((meal) => minutes(times[meal.id]) <= current);
  return arrived.at(-1) ?? pending[0];
}
