import { apiFetch } from "../../../utils/apiClient";
import { observePilotRewards, recordPilotEvent, type PilotEventInput } from "../analytics/pilot-analytics";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import type { ProtocolStepId } from "../state/wellness-home-store";

const BASE = "/api/v1/people/me/protocol-rewards";
export const PROTOCOL_REWARDS_UPDATED = "wellness-protocol-rewards-updated";

export interface ProtocolRewardDay {
  localDate: string;
  steps: Partial<Record<ProtocolStepId, number>>;
  bonus: number;
  closed: boolean;
}

export interface ProtocolRewards {
  today: ProtocolRewardDay;
  balance: number;
  legacyBalance: number;
  level: number;
  levelName: string;
  /** Puntos con los que se llega al siguiente nivel; null/ausente en el nivel máximo. */
  nextLevelAt?: number | null;
  streak: number;
  longestStreak: number;
  history: ProtocolRewardDay[];
  receipt?: { step: ProtocolStepId; amount: number; created: boolean } | null;
}

// AWA-170: paso del protocolo → dimensión `paso` del catálogo de analítica.
const PILOT_STEP: Record<Exclude<ProtocolStepId, "chest">, "exercise" | "nutrition" | "vitals" | "mindfulness"> = {
  exercise: "exercise", diet: "nutrition", vitals: "vitals", emotional: "mindfulness",
};

export async function getProtocolRewards(account: string, signal?: AbortSignal) {
  const result = await apiFetch<ProtocolRewards>(BASE, { expectedUserId: account, signal, cache: "no-store" });
  observePilotRewards(account, result);
  return result;
}

async function writeProtocolRewards(account: string, action: "steps" | "close", data: object) {
  const result = await apiFetch<ProtocolRewards>(`${BASE}/${action}`, {
    method: "POST", expectedUserId: account, body: data,
  });
  if (motorPlanUserId() !== account) throw new Error("Protocol account changed");
  window.dispatchEvent(new CustomEvent(PROTOCOL_REWARDS_UPDATED, { detail: { account, result } }));
  return result;
}

export async function submitProtocolStep(account: string, localDate: string, step: ProtocolStepId) {
  const result = await writeProtocolRewards(account, "steps", { localDate, step });
  // Solo el crédito nuevo confirmado por el servidor cuenta; un reintento devuelve `created: false`.
  if (result.receipt?.created && result.receipt.step === step) {
    const event: PilotEventInput = step === "chest"
      ? { name: "cofre_abierto" }
      : { name: "paso_completado", properties: { paso: PILOT_STEP[step] } };
    recordPilotEvent(event, `${step === "chest" ? "cofre" : "paso:" + step}:${result.today.localDate}`, account);
  }
  observePilotRewards(account, result);
  return result;
}

export async function closeProtocolDay(account: string, localDate: string) {
  const result = await writeProtocolRewards(account, "close", { localDate });
  if (result.today.closed) recordPilotEvent({ name: "protocolo_completado" }, `protocolo:${result.today.localDate}`, account);
  observePilotRewards(account, result);
  return result;
}

/** Asiento del libro anterior (comidas, hidratación y el programa previo). */
export interface LegacyRewardEntry {
  id: string | number;
  amount: number;
  balanceAfter: number;
  /** Instante UTC del asiento. */
  awardedAt: string;
  /** Texto del enum `XpReason` del servidor (p. ej. `NUTRITION_MEAL_COMPLETE`). */
  reason: string;
}

/** AWA-218: una página (50 asientos, del más reciente al más antiguo) del libro anterior. */
export function getLegacyRewardHistory(account: string, page: number, signal?: AbortSignal) {
  return apiFetch<LegacyRewardEntry[]>(`${BASE}/legacy-history?page=${page}`, {
    expectedUserId: account, signal, cache: "no-store",
  });
}
