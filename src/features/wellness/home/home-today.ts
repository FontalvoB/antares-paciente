/**
 * "Tu día" de Inicio v2 (AWA-210).
 *
 * Con sesión, el Motor fija la fecha y las metas. El programa y las
 * recompensas confirman el consumo y los pasos de esa cuenta y fecha.
 * El registro de dieta del dispositivo solo pertenece al modo local.
 */
import type { MotorDay } from "../calendar/motor-plan-api";
import { buildDietDay, sumMacros } from "../nutrition/diet-plan";
import { readDietDay, readDietPlanDetails } from "../nutrition/diet-store";
import type { HomeNutritionIntake } from "./useHomeNutritionIntake";
import type { ProtocolRewards } from "../protocol/protocol-rewards-api";
import {
  PROTOCOL_STEPS,
  adherencePct,
  localISODate,
  parseLocalDate,
  type ProtocolStepId,
  type WellnessHomeData,
  type WellnessProtocolHistory,
} from "../state/wellness-home-store";

export type MotorDayView =
  | { kind: "legacy" | "loading" | "unlinked" | "error" }
  | { kind: "locked"; contentReview?: boolean }
  | { kind: "ready"; day: MotorDay; stale?: boolean };

export type PlanStatus =
  /** Plan con datos de hoy. */
  | "ready"
  /** Consultando el plan. */
  | "loading"
  /** Sin plan: Inicio muestra el onboarding corto. */
  | "none"
  /** Plan bloqueado, en revisión o sin conexión. */
  | "unavailable";

export interface Progress {
  value: number;
  goal: number;
}

export interface HomeToday {
  status: PlanStatus;
  /** Fecha local del día del plan (yyyy-mm-dd). */
  date: string;
  /** Día del programa (1..365) o `null` si no se conoce. */
  day: number | null;
  paused: boolean;
  /** Pasos del protocolo hechos hoy; `null` mientras no llega el dato. */
  steps: (Progress & { nextStep: ProtocolStepId | null }) | null;
  /** Pasos confirmados para esta cuenta y fecha; ausente si el estado no se conoce. */
  completedStepIds?: readonly ProtocolStepId[];
  /** Agua registrada hoy en ml (misma fuente que Nutrición). */
  water: { value: number | null; goal: number } | null;
  /** Kcal registradas hoy (misma fuente que Nutrición). */
  kcal: { value: number | null; goal: number } | null;
  streak: number | null;
  adherencePct?: number;
  level?: number;
  /** Cierre del día pendiente según el Motor. */
  closeDayOpen: boolean;
}

export interface HomeTodayInput {
  motor: MotorDayView;
  /** Datos locales del plan (`useWellnessOverview`). */
  local: WellnessHomeData;
  rewards: { account: string | null; snapshot?: ProtocolRewards; unavailable: boolean };
  account: string | null;
  intake: HomeNutritionIntake | null;
  now: Date;
}

function stepsFrom(done: ReadonlySet<ProtocolStepId>) {
  const next = PROTOCOL_STEPS.find((step) => !done.has(step.id))?.id ?? null;
  return { value: done.size, goal: PROTOCOL_STEPS.length, nextStep: next };
}

function rewardSteps(day: ProtocolRewards["today"]) {
  return PROTOCOL_STEPS.map(step => step.id).filter(id => day.steps[id] !== undefined);
}

export function weeklyRewardAdherence(snapshot: ProtocolRewards) {
  const date = parseLocalDate(snapshot.today.localDate);
  if (!date || !Array.isArray(snapshot.history)) return undefined;
  const history: WellnessProtocolHistory = {};
  for (const day of snapshot.history) history[day.localDate] = rewardSteps(day);
  history[snapshot.today.localDate] = rewardSteps(snapshot.today);
  return adherencePct(history, date);
}

/** Agua y kcal del día con las mismas fórmulas que `WellnessDiet`. */
function localNutrition(local: WellnessHomeData, now: Date) {
  const log = readDietDay(now, local.plan.startDate);
  const consumedKcal = Math.round(sumMacros(Object.values(log.eaten).map((meal) => meal.values)).kcal);
  const prefs = readDietPlanDetails();
  const plan = buildDietDay({ ...local.plan, weightKg: prefs.weightKg }, local.day, prefs, log.choices);
  return {
    water: { value: log.waterMl, goal: plan.waterMl },
    kcal: { value: consumedKcal, goal: Math.round(local.plan.kcal) },
  };
}

function progress(value: number | null | undefined, goal: number | undefined) {
  return typeof goal === "number" && Number.isFinite(goal) && goal > 0
    ? { value: value ?? null, goal: Math.round(goal) }
    : null;
}

export function buildHomeToday(input: HomeTodayInput): HomeToday {
  const { motor, local, rewards, now, account, intake } = input;
  const empty: HomeToday = {
    status: "loading", date: localISODate(now), day: null, paused: false, steps: null,
    water: null, kcal: null, streak: null, closeDayOpen: false,
  };

  if (motor.kind === "legacy") {
    if (account) return empty;
    // Sin cuenta del Motor: el plan local, salvo que sea el ejemplo.
    if (local.isDemo) return { ...empty, status: "none" };
    const done = new Set(local.protocol.filter((step) => step.done).map((step) => step.id));
    return {
      ...empty,
      status: "ready",
      day: local.day,
      steps: stepsFrom(done),
      completedStepIds: [...done],
      ...localNutrition(local, now),
      streak: local.streakDays,
      adherencePct: local.adherencePct,
      level: local.level,
    };
  }
  if (motor.kind === "loading") return empty;
  if (motor.kind === "unlinked") return { ...empty, status: "none" };
  if (motor.kind !== "ready") return { ...empty, status: "unavailable" };

  const { day } = motor;
  const currentIntake = account && intake?.account === account && intake.date === day.todayLocalDate
    ? intake : null;
  // Los pasos los confirma el servidor; sin respuesta no se inventa un 0/5.
  const snapshot = account && rewards.account === account && !rewards.unavailable &&
    rewards.snapshot?.today.localDate === day.todayLocalDate
    ? rewards.snapshot
    : null;
  const completedStepIds = snapshot ? rewardSteps(snapshot.today) : undefined;
  return {
    status: "ready",
    date: day.todayLocalDate,
    day: day.today,
    paused: day.status.state === "paused",
    steps: completedStepIds ? stepsFrom(new Set(completedStepIds)) : null,
    completedStepIds,
    adherencePct: snapshot ? weeklyRewardAdherence(snapshot) : undefined,
    level: snapshot?.level,
    water: progress(currentIntake?.waterMl, day.nutrition?.waterMl),
    kcal: progress(currentIntake?.kcal, day.nutrition?.kcal),
    streak: day.streak,
    closeDayOpen: day.logStatus !== "recorded",
  };
}
