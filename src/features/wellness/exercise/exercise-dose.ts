import type { PlannedExercise } from "./exercise-plan";

type Translate = (key: string, params?: Record<string, string>) => string;

/** «5 min» o «2 series × 8 reps»; el descanso va aparte. */
export function doseText(exercise: PlannedExercise, t: Translate, number: Intl.NumberFormat): string {
  const { sets, reps, minutes, holdSec } = exercise.dose;
  if (sets && reps) {
    return t("{sets} series × {reps} reps", { sets: number.format(sets), reps: number.format(reps) });
  }
  if (sets && holdSec) {
    return t("{sets} series × {seconds} s", { sets: number.format(sets), seconds: number.format(holdSec) });
  }
  const total = exercise.allottedMinutes ?? minutes;
  return total ? t("{minutes} min", { minutes: number.format(total) }) : "";
}

export function restText(exercise: PlannedExercise, t: Translate, number: Intl.NumberFormat): string {
  const { restSec } = exercise.dose;
  return restSec ? t("Descanso {seconds} s", { seconds: number.format(restSec) }) : "";
}
