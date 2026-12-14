import { useCallback, useEffect, useState } from "react";
import { MOTOR_ADJUSTMENT_CHANGED, MOTOR_CLOSURE_CONFIRMED, motorPlanUserId } from "../calendar/motor-plan-api";
import { readMotorPace, type MotorPaceReview } from "./motor-pace-api";

export type MotorPaceState =
  | { status: "off" }
  | { status: "loading"; review?: MotorPaceReview }
  | { status: "error"; review?: MotorPaceReview }
  | { status: "ready"; review: MotorPaceReview };

/**
 * Revisión del ritmo del plan propio. Se vuelve a leer cuando el plan cambia
 * (cierre del día, ajuste o cambio de ritmo) para que los bloqueos sigan al día.
 */
export function useMotorPace(owner: string | null, enabled: boolean) {
  const [state, setState] = useState<MotorPaceState>({ status: "off" });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!owner || !enabled) {
      setState({ status: "off" });
      return;
    }
    const controller = new AbortController();
    setState((previous) => ({ status: "loading", review: "review" in previous ? previous.review : undefined }));
    readMotorPace(owner, controller.signal).then(
      (review) => {
        if (!controller.signal.aborted && motorPlanUserId() === owner) setState({ status: "ready", review });
      },
      () => {
        if (!controller.signal.aborted) setState((previous) => ({
          status: "error", review: "review" in previous ? previous.review : undefined,
        }));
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
