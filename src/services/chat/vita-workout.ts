import { apiFetch } from "../../utils/apiClient";
import { requireLegalConsent } from "../../utils/legalConsents";
import type { VitaEnvelope } from "../../utils/vitaActions";
import type { MotorExerciseSession } from "../../features/wellness/calendar/motor-plan-api";
import type { VitaRequestContext } from "./vita-service";

interface WorkoutDay {
  todayLocalDate: string;
  day: number;
  state: string;
  exercise?: MotorExerciseSession;
}

export function workoutFingerprint(exercise: MotorExerciseSession) {
  return JSON.stringify(exercise.items.map(({ id, minutes, strength }) => [id, minutes, strength]));
}

// No interpolar la referencia opaca en la URL. Solo la sesión publicada
// para esta cuenta puede autorizar la entrada desde una tarjeta anterior.
export async function resolveVitaWorkout(ref: string, channel: "chat" | "voice", context: VitaRequestContext) {
  const { owner, signal, language } = context;
  if (!owner) return null;
  await requireLegalConsent(channel, language, signal);
  const result = await apiFetch<VitaEnvelope<WorkoutDay>>("/api/v1/vita/me/context?scope=exercise", {
    expectedUserId: owner, signal, cache: "no-store",
  });
  const day = result.data;
  if (result.status !== "ok" || !day?.exercise?.items?.length || day.state === "paused" ||
      !day.todayLocalDate || day.todayLocalDate !== result.localDate || !Number.isInteger(day.day) ||
      !result.actions?.some(action => action.type === "guided_workout" && action.ref === ref)) return null;
  return { owner, day: day.day, date: day.todayLocalDate, fingerprint: workoutFingerprint(day.exercise) };
}

type Entry = NonNullable<Awaited<ReturnType<typeof resolveVitaWorkout>>>;
let entry: Entry | null = null;
const listeners = new Set<() => void>();
let expiry: number | undefined;

export function setVitaWorkout(next: Entry | null) {
  window.clearTimeout(expiry);
  entry = next;
  if (entry) expiry = window.setTimeout(() => setVitaWorkout(null), 30000);
  listeners.forEach(listener => listener());
}

export const currentVitaWorkout = () => entry;
export function subscribeVitaWorkout(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
