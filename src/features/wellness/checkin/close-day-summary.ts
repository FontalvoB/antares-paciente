import { sumMacros } from "../nutrition/diet-plan";
import { readDietDay } from "../nutrition/diet-store";
import type { useMotorDay } from "../calendar/useMotorDay";
import type { useWellnessOverview } from "../home/useWellnessOverview";

type MotorState = ReturnType<typeof useMotorDay>;
type Overview = ReturnType<typeof useWellnessOverview>;

/**
 * Racha con la misma fuente y regla que Inicio (`WellnessHome`): motor remoto
 * si el plan está listo, recompensas de la cuenta si existe, y si no la racha
 * local del protocolo. `null` significa "sin dato": no se inventa ni se promete.
 */
export function resolveStreak(
  motor: MotorState,
  overview: Overview,
): number | null {
  if (motor.kind === "ready") return motor.day.streak;
  if (overview.rewards.account)
    return overview.rewards.snapshot?.streak ?? null;
  return overview.streakDays;
}

export interface CloseDaySummaryData {
  protocolDone: number;
  protocolTotal: number;
  waterMl: number;
  kcal: number;
  streak: number | null;
}

/**
 * Resumen posterior al cierre con datos reales del día: progreso del protocolo,
 * agua y calorías registradas (mismo almacén que Nutrición) y racha vigente.
 * No hay fuente de pasos ni de ánimo: no se muestran.
 */
export function closeDaySummary(
  today: Date,
  motor: MotorState,
  overview: Overview,
): CloseDaySummaryData {
  const diet = readDietDay(today, overview.plan.startDate);
  const kcal = sumMacros(
    Object.values(diet.eaten).flatMap((meal) => (meal ? [meal.values] : [])),
  ).kcal;
  return {
    protocolDone: overview.protocolDone,
    protocolTotal: overview.protocol.length,
    waterMl: diet.waterMl,
    kcal: Math.round(kcal),
    streak: resolveStreak(motor, overview),
  };
}
