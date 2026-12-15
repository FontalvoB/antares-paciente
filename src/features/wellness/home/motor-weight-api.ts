import { apiFetch } from "../../../utils/apiClient";

const WEIGHT = "/api/v1/people/me/plan/weight";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type WeightEntrySource = "log" | "clinical";
export type BmiCategory = "under" | "reference" | "over" | "obesity";

/** Un pesaje. `deltaKg` compara con el pesaje anterior; el primero no lo trae. */
export interface MotorWeightEntry { date: string; day: number; kg: number; deltaKg: number | null; source: WeightEntrySource }
/** Promedio de una semana del plan (semana 1 = días 1-7). */
export interface MotorWeightWeek { week: number; from: string; avgKg: number; count: number; deltaKg: number | null }
/** Peso que el plan espera ese día: la referencia del modelo, no una promesa. */
export interface MotorWeightPlanPoint { day: number; date: string; kg: number }
export interface MotorWeightMilestone { pct: 25 | 50 | 75 | 100; reachedOn: string | null }
export interface MotorWeightBmi { value: number; category: BmiCategory }

/** Progreso de peso calculado por el motor: la app solo lo dibuja. */
export interface MotorWeightProgress {
  goal: "bajar" | "masa" | "def";
  startDate: string;
  today: number;
  todayDate: string;
  startWeightKg: number;
  targetWeightKg: number | null;
  heightCm: number | null;
  currentKg: number | null;
  lastWeighInDate: string | null;
  daysSinceWeighIn: number | null;
  changeKg: number | null;
  changePct: number | null;
  /** kg por semana (negativo = baja), sobre las últimas cuatro semanas. */
  weeklyRateKg: number | null;
  goalProgressPct: number | null;
  remainingKg: number | null;
  weighInsLast30Days: number;
  weighInWeeksInARow: number;
  projectedGoalDay: number | null;
  projectedGoalDate: string | null;
  bmi: MotorWeightBmi | null;
  startBmi: MotorWeightBmi | null;
  bestWeekDeltaKg: number | null;
  bestWeek: number | null;
  milestones: MotorWeightMilestone[];
  weeks: MotorWeightWeek[];
  /** Del más reciente al más antiguo. */
  entries: MotorWeightEntry[];
  plan: MotorWeightPlanPoint[];
}

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nullableFinite = (value: unknown) => value === null || finite(value);
const nullableDate = (value: unknown) => value === null || (typeof value === "string" && DATE.test(value));

export function isMotorWeightProgress(value: MotorWeightProgress | null | undefined): value is MotorWeightProgress {
  return Boolean(value && DATE.test(value.startDate) && DATE.test(value.todayDate) && finite(value.startWeightKg) &&
    Number.isInteger(value.today) &&
    nullableFinite(value.currentKg) && nullableFinite(value.targetWeightKg) && nullableDate(value.projectedGoalDate) &&
    Array.isArray(value.entries) && value.entries.every((entry) => DATE.test(entry?.date) && finite(entry.kg)) &&
    Array.isArray(value.weeks) && Array.isArray(value.milestones) &&
    Array.isArray(value.plan) && value.plan.every((point) => DATE.test(point?.date) && finite(point.kg)));
}

export async function readMotorWeight(expectedUserId: string, signal: AbortSignal) {
  const progress = await apiFetch<MotorWeightProgress>(WEIGHT, { expectedUserId, signal, cache: "no-store" });
  if (!isMotorWeightProgress(progress)) throw new Error("Invalid Motor 365 weight progress");
  return progress;
}
