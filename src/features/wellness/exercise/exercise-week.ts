/**
 * Semana de Ejercicio (lunes a domingo). El plan del Motor solo trae el tipo
 * de hoy; el resto de la semana sale del patrón del catálogo para el objetivo
 * cuyo patrón coincide con el tipo de hoy (UX_MAP §Ejercicio, «inferido»).
 * Si ningún patrón coincide, solo se conoce hoy.
 */
import { PATTERN } from "./exercise-catalog";
import { localISODate, parseLocalDate } from "../state/wellness-home-store";
import type { WellnessGoal } from "../domain/types";

export interface ExerciseWeekDay {
  iso: string;
  /** Día del plan (1–365) o `null` fuera del plan. */
  planDay: number | null;
  /** Letra del patrón (C, F, M…) si se conoce. */
  letter?: string;
  today: boolean;
  past: boolean;
  done: boolean;
}

/** Objetivo cuyo patrón pone `letter` en `planDay`; prefiere `hint`. */
export function inferGoal(planDay: number, letter: string | undefined, hint?: WellnessGoal): WellnessGoal | undefined {
  if (!letter) return undefined;
  const index = (Math.max(1, planDay) - 1) % 7;
  const matches = (Object.keys(PATTERN) as WellnessGoal[]).filter((goal) => PATTERN[goal][index] === letter);
  return hint && matches.includes(hint) ? hint : matches[0];
}

export function buildExerciseWeek(input: {
  todayIso: string;
  todayPlanDay: number;
  todayLetter?: string;
  goalHint?: WellnessGoal;
  doneDates: ReadonlySet<string>;
}): ExerciseWeekDay[] {
  const today = parseLocalDate(input.todayIso) ?? new Date();
  const goal = inferGoal(input.todayPlanDay, input.todayLetter, input.goalHint);
  const pattern = goal ? PATTERN[goal] : undefined;
  const offset = (today.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - offset + index);
    const iso = localISODate(date);
    const shift = index - offset;
    const planDay = input.todayPlanDay + shift;
    const inPlan = planDay >= 1 && planDay <= 365;
    const letter = shift === 0 ? input.todayLetter
      : inPlan && pattern ? pattern[(planDay - 1) % pattern.length] : undefined;
    return {
      iso,
      planDay: inPlan ? planDay : null,
      letter: inPlan ? letter : undefined,
      today: shift === 0,
      past: shift < 0,
      done: input.doneDates.has(iso),
    };
  });
}
