import { useCallback, useEffect, useState } from "react";
import { MOTOR_ADJUSTMENT_CHANGED, MOTOR_CLOSURE_CONFIRMED, motorPlanUserId } from "../calendar/motor-plan-api";
import { ApiError } from "../../../utils/apiClient";
import { readMotorPace, type MotorPaceReview } from "./motor-pace-api";

export type MotorPaceState =
  | { status: "off" }
  /** La cuenta todavía no tiene un plan que se pueda acelerar. */
  | { status: "unavailable" }
  | { status: "loading"; review?: MotorPaceReview }
  | { status: "error"; review?: MotorPaceReview }
  | { status: "ready"; review: MotorPaceReview };

const NO_PLAN = new Set([403, 404, 409]);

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
      (error) => {
        if (controller.signal.aborted) return;
        // Sin persona en el motor (404), plan bloqueado (409) o sin acceso (403): reintentar no lo cambia.
        if (error instanceof ApiError && NO_PLAN.has(error.status ?? 0)) return setState({ status: "unavailable" });
        setState((previous) => ({ status: "error", review: "review" in previous ? previous.review : undefined }));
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
