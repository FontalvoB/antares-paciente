import type { WellnessHomeData } from "../state/wellness-home-store";
import type { MotorDayView } from "./home-today";
import { GOAL_LABEL } from "./useWellnessOverview";

export function patientObjective(motor: MotorDayView, account: string | null) {
  if (!account || motor.kind !== "ready" || motor.stale || motor.day.real !== true) return null;
  const objective = motor.day.objective;
  if (!objective || !Object.hasOwn(GOAL_LABEL, objective.goal)) return null;
  return objective;
}

/**
 * Objetivo que Inicio puede afirmar (AWA-214): un objetivo elegido para la
 * cuenta actual y, para el Motor, vinculado al plan vigente. Una coincidencia
 * de fecha no acredita la cuenta de un plan antiguo.
 */
export function verifiedPlanGoal(
  data: Pick<WellnessHomeData, "isDemo" | "plan">,
  motor: MotorDayView,
  account: string | null,
): string | null {
  const objective = patientObjective(motor, account);
  if (objective) return GOAL_LABEL[objective.goal];
  if (data.isDemo || data.plan.goalOwner !== account) return null;
  const owned = motor.kind === "legacy"
    ? !account
    : motor.kind === "ready" && !motor.stale && motor.day.real === true &&
      Boolean(motor.day.startDate) && motor.day.startDate === data.plan.startDate;
  return owned ? (GOAL_LABEL[data.plan.goal] ?? null) : null;
}
