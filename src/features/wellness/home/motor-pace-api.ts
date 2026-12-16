import { apiFetch } from "../../../utils/apiClient";
import { MOTOR_ADJUSTMENT_CHANGED, motorPlanUserId } from "../calendar/motor-plan-api";

const PACE = "/api/v1/people/me/plan/pace";

export type MotorPaceCode = "s" | "m" | "max";

/** Códigos estables del motor. La app los traduce; nunca muestra el código. */
export type MotorPaceBlocker =
  | "goal" | "no_target" | "plan_ending" | "maintain" | "max_pace" | "min_pace" | "limit" | "screening"
  | "symptoms" | "paused" | "break" | "too_early" | "cooldown" | "weigh_in" | "floor" | "no_effect";

export interface MotorPaceOption {
  pace: MotorPaceCode;
  /** Calorías del día siguiente con este ritmo. */
  kcal: number;
  goalDay: number | null;
  goalDate: string | null;
  endWeightKg: number | null;
}

export interface MotorPaceReview {
  goal: "bajar" | "masa" | "def";
  ver: number;
  today: number;
  fromDay: number;
  fromDate: string;
  floorKcal: number;
  current: MotorPaceOption;
  faster: MotorPaceOption | null;
  fasterBlockers: MotorPaceBlocker[];
  fasterAvailableDay: number | null;
  fasterAvailableDate: string | null;
  slower: MotorPaceOption | null;
  slowerBlockers: MotorPaceBlocker[];
  accelerationsUsed: number;
  accelerationsLimit: number;
  /**
   * AWA-251: días de la ventana móvil en que se cuentan las aceleraciones (182 ≈ 6 meses).
   * Un backend anterior no lo envía: entonces el límite es de todo el plan.
   */
  accelerationsWindowDays?: number;
}

const PACES = new Set<unknown>(["s", "m", "max"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isOption(value: MotorPaceOption | null | undefined): value is MotorPaceOption {
  return Boolean(value && PACES.has(value.pace) && Number.isFinite(value.kcal) && value.kcal > 0 &&
    (value.goalDate === null || DATE.test(value.goalDate)));
}

export function isMotorPaceReview(value: MotorPaceReview | null | undefined): value is MotorPaceReview {
  return Boolean(value && isOption(value.current) && Number.isInteger(value.ver) && DATE.test(value.fromDate) &&
    (value.faster === null || isOption(value.faster)) && (value.slower === null || isOption(value.slower)) &&
    Array.isArray(value.fasterBlockers) && Array.isArray(value.slowerBlockers) &&
    Number.isInteger(value.accelerationsUsed) && Number.isInteger(value.accelerationsLimit) &&
    (value.accelerationsWindowDays === undefined ||
      (Number.isInteger(value.accelerationsWindowDays) && value.accelerationsWindowDays > 0)));
}

export async function readMotorPace(expectedUserId: string, signal: AbortSignal) {
  const review = await apiFetch<MotorPaceReview>(PACE, { expectedUserId, signal, cache: "no-store" });
  if (!isMotorPaceReview(review)) throw new Error("Invalid Motor 365 pace review");
  return review;
}

/** Cambia el ritmo desde mañana. El motor vuelve a validar todo y exige la versión revisada. */
export async function changeMotorPace(expectedUserId: string, to: MotorPaceCode, ver: number, signal?: AbortSignal) {
  const review = await apiFetch<MotorPaceReview>(PACE, {
    expectedUserId, method: "POST", signal, cache: "no-store", timeoutMs: 20_000,
    body: { to, ver, acknowledged: true },
  });
  if (!isMotorPaceReview(review)) throw new Error("Invalid Motor 365 pace review");
  if (motorPlanUserId() === expectedUserId) window.dispatchEvent(new Event(MOTOR_ADJUSTMENT_CHANGED));
  return review;
}
