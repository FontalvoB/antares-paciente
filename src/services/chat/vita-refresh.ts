import { measurementsKeys, nutritionKeys, programKeys } from "../../hooks/queryKeys";
import { queryClient } from "../../utils/queryClient";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { MOTOR_DAY_REFRESH } from "../../features/wellness/calendar/useMotorDay";
import { MOTOR_CLOSURE_CONFIRMED } from "../../features/wellness/calendar/motor-plan-api";
import { getProtocolRewards, PROTOCOL_REWARDS_UPDATED } from "../../features/wellness/protocol/protocol-rewards-api";
import type { CaptureKind } from "./vita-capture";

export const VITA_INTAKE_REFRESH = "vita:intake-refresh";
const received = new Set<string>();
let lastOwner: string | undefined;
let rewards: AbortController | undefined;

/** Un comprobante puede volver tras un reintento. Nunca sumar valores de la
 * propuesta ni volver a ejecutar una escritura para actualizar la pantalla. */
export function refreshVitaCapture(owner: string, receiptId: string, kind: CaptureKind) {
  const current = () => sessionUserId(getAccessToken()) === owner;
  if (!current()) return;
  if (lastOwner !== owner) {
    received.clear();
    lastOwner = owner;
  }
  if (received.has(receiptId)) return;
  received.add(receiptId);
  if (received.size > 128) received.delete(received.values().next().value!);

  const invalidate = (queryKey: readonly unknown[]) => {
    void queryClient.invalidateQueries({ queryKey }).catch(() => {});
  };
  invalidate(programKeys.all);
  if (kind === "record_water" || kind === "record_meal") {
    invalidate(nutritionKeys.myNutritionPlan);
    window.dispatchEvent(new Event(VITA_INTAKE_REFRESH));
  }
  if (kind === "record_measurement") {
    invalidate(measurementsKeys.myMeasurements);
    invalidate(measurementsKeys.myMetricsHistory);
  }
  if (kind === "record_medication_dose" || kind === "record_prn_dose" || kind === "snooze_dose") {
    invalidate(["medications", "workspace", owner]);
    invalidate(["medications", "inventory", owner]);
  }
  rewards?.abort();
  if (kind === "close_day") {
    // El cierre ya tiene un listener tanto en el Motor como en Protocolo.
    window.dispatchEvent(new Event(MOTOR_CLOSURE_CONFIRMED));
    return;
  }
  window.dispatchEvent(new Event(MOTOR_DAY_REFRESH));
  const controller = new AbortController();
  rewards = controller;
  void getProtocolRewards(owner, controller.signal).then(result => {
    if (controller.signal.aborted || !current()) return;
    window.dispatchEvent(new CustomEvent(PROTOCOL_REWARDS_UPDATED, { detail: { account: owner, result } }));
  }).catch(() => {
    // Protocolo reintenta en su ciclo habitual. El registro ya se confirmó.
  });
}
