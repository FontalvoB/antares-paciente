import { apiFetch } from "./apiClient";

export interface PrnPlan {
  id: string;
  name: string;
  dosage: number;
  unit: string;
  minIntervalMinutes: number;
  maxPerDay: number;
  timeZone: string;
}

export interface PrnIntake {
  id: string;
  regimenId: string;
  name: string;
  dosage: number;
  unit: string;
  occurredAt: string;
  reason?: string | null;
}

export interface PrnRecord {
  clientRequestId: string;
  occurredAt: string;
  reason?: string;
}

const path = "/api/v1/me/medications/prn";

export async function fetchPrn(owner: string, signal: AbortSignal) {
  const options = { expectedUserId: owner, signal, cache: "no-store" as const };
  const plans = await apiFetch<PrnPlan[]>(path, options);
  if (!Array.isArray(plans)) throw new Error("Invalid PRN response");
  const history = plans.length
    ? await apiFetch<PrnIntake[]>(path + "/intakes", options)
    : [];
  if (!Array.isArray(history)) throw new Error("Invalid PRN history");
  return plans.map(plan => ({
    ...plan,
    history: history.filter(item => item.regimenId === plan.id),
  }));
}

export function recordPrn(owner: string, id: string, body: PrnRecord) {
  return apiFetch<unknown>(path + "/" + encodeURIComponent(id) + "/intakes", {
    method: "POST", expectedUserId: owner, body,
  });
}

/** Día de la pauta, no del dispositivo. Los límites se validan en el servidor. */
export function prnDay(timeZone: string, when: number) {
  if (!timeZone || !Number.isFinite(when)) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(when);
  } catch {
    return null;
  }
}
