import { useCallback, useEffect, useState } from "react";
import { MOTOR_ADJUSTMENT_CHANGED, MOTOR_CLOSURE_CONFIRMED, motorPlanUserId } from "../calendar/motor-plan-api";
import { ApiError } from "../../../utils/apiClient";
import { readMotorWeight, type MotorWeightProgress } from "./motor-weight-api";

export type MotorWeightState =
  | { status: "off" }
  /** La cuenta no tiene un plan del que se pueda calcular el progreso (sin persona, plan bloqueado o sin acceso). */
  | { status: "unavailable" }
  | { status: "loading"; progress?: MotorWeightProgress }
  | { status: "error"; progress?: MotorWeightProgress }
  | { status: "ready"; progress: MotorWeightProgress };

const NO_PLAN = new Set([403, 404, 409]);

/**
 * Progreso de peso del plan propio (`GET /people/me/plan/weight`). Se vuelve a leer cuando el plan cambia
 * (cierre del día o ajuste) para que las cifras sigan al día. Si falla, conserva lo último que mostró.
 */
export function useMotorWeight(owner: string | null, enabled: boolean) {
  const [state, setState] = useState<MotorWeightState>({ status: "off" });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!owner || !enabled) {
      setState({ status: "off" });
      return;
    }
    const controller = new AbortController();
    setState((previous) => ({ status: "loading", progress: "progress" in previous ? previous.progress : undefined }));
    readMotorWeight(owner, controller.signal).then(
      (progress) => {
        if (!controller.signal.aborted && motorPlanUserId() === owner) setState({ status: "ready", progress });
      },
      (error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && NO_PLAN.has(error.status ?? 0)) return setState({ status: "unavailable" });
        setState((previous) => ({ status: "error", progress: "progress" in previous ? previous.progress : undefined }));
      },
    );
    return () => controller.abort();
  }, [owner, enabled, attempt]);

  useEffect(() => {
    if (!owner || !enabled) return;
    window.addEventListener(MOTOR_ADJUSTMENT_CHANGED, reload);
    window.addEventListener(MOTOR_CLOSURE_CONFIRMED, reload);
    return () => {
      window.removeEventListener(MOTOR_ADJUSTMENT_CHANGED, reload);
      window.removeEventListener(MOTOR_CLOSURE_CONFIRMED, reload);
    };
  }, [owner, enabled, reload]);

  return { state, reload };
}
