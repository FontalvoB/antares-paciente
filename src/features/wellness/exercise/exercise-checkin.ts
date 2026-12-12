/**
 * Chequeo «¿Algo te molesta hoy?» de Ejercicio. Se guarda en el teléfono por
 * cuenta y día, ajusta la sesión de hoy y prellena el cierre del día, que es
 * el que lo envía al Motor (`PUT /people/{personId}/logs/{day}`: `pain`,
 * `sym[]`). No hay un endpoint para enviarlo aparte (UX_MAP §Ejercicio).
 */
import type { ExerciseCheckin } from "./exercise-plan";

export const EXERCISE_CHECKIN_KEY = "wellness.exercise.checkin.v1";

export function exerciseCheckinKey(account?: string | null): string {
  return account ? `${EXERCISE_CHECKIN_KEY}.${account}` : EXERCISE_CHECKIN_KEY;
}

/** Chequeo guardado para esa fecha (y día del plan, si lo hay). */
export function readExerciseCheckin(account: string | null | undefined, date: string, day?: number): ExerciseCheckin | null {
  try {
    const stored = JSON.parse(localStorage.getItem(exerciseCheckinKey(account)) ?? "null") as
      (ExerciseCheckin & { date?: string; day?: number }) | null;
    if (!stored || stored.date !== date || (day !== undefined && stored.day !== undefined && stored.day !== day)) return null;
    return { pain: stored.pain ?? 0, fatigue: Boolean(stored.fatigue), dizziness: Boolean(stored.dizziness) };
  } catch {
    return null;
  }
}

export function hasExerciseConcern(check: ExerciseCheckin | null): check is ExerciseCheckin {
  return Boolean(check && (check.pain > 0 || check.fatigue || check.dizziness));
}

/** Lo que el chequeo aporta al cierre del día: dolor y síntomas (mareo, fatiga). */
export function closeDayPrefill(check: ExerciseCheckin | null): { pain?: number; symptoms: ("mareo" | "fatiga")[] } | null {
  if (!hasExerciseConcern(check)) return null;
  const symptoms: ("mareo" | "fatiga")[] = [];
  if (check.dizziness) symptoms.push("mareo");
  if (check.fatigue) symptoms.push("fatiga");
  return { pain: check.pain, symptoms };
}
