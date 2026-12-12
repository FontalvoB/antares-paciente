import { toLocalISODate } from "../../../utils/dates";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { completeProtocolStep } from "../state/wellness-home-store";
import { getProtocolRewards, submitProtocolStep } from "./protocol-rewards-api";

// La medición ya está guardada. Un reintento solo acredita el paso, sin enviar valores.
export async function creditVitals(account: string | undefined, realMode: boolean, measuredAt: Date) {
  const date = toLocalISODate(measuredAt);
  if (date !== toLocalISODate()) return 0;
  if (!realMode) return completeProtocolStep("vitals", measuredAt).pointsEarned;
  if (!account || motorPlanUserId() !== account) throw new Error("Protocol account unavailable");
  const { today } = await getProtocolRewards(account);
  if (today.closed || today.steps.vitals !== undefined || today.localDate !== date) return 0;
  if (motorPlanUserId() !== account) throw new Error("Protocol account changed");
  const { receipt } = await submitProtocolStep(account, date, "vitals");
  return receipt?.created && receipt.step === "vitals" ? receipt.amount : 0;
}
