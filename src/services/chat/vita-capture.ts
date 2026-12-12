import { ApiError, apiFetch } from "../../utils/apiClient";
import { assertLegalConsentOwner, requireLegalConsent } from "../../utils/legalConsents";
import type { VitaRequestContext } from "./vita-service";

const fieldsByKind = {
  record_measurement: ["metricCode", "value", "unitCode", "observedAt"],
  record_medication_dose: ["scheduledAt", "status", "observedAt"],
  snooze_dose: ["scheduledAt", "snoozeMinutes", "observedAt"],
  record_prn_dose: ["scheduledAt", "status", "observedAt"],
  record_meal: ["mealCode", "calories", "proteinG", "carbsG", "fatG", "fiberG", "observedAt"],
  record_water: ["amountMl", "observedAt"],
  record_checkin: ["moodScore", "localDate"],
  close_day: ["localDate", "moodScore"],
  complete_protocol_step: ["step", "localDate"],
  record_symptom: ["symptom", "observedAt"],
  complete_exercise: ["localDate", "day", "minutes"],
} as const;

export type CaptureKind = keyof typeof fieldsByKind;
export interface CaptureAction {
  type: "capture_proposal";
  proposalId: string;
  kind: CaptureKind;
  resumen: string;
  campos: Record<string, string | number>;
  expiresAt: string;
  requiresAdditionalConfirmation: boolean;
}

export function parseCapture(raw: Record<string, unknown>): CaptureAction | null {
  const { proposalId, kind, resumen, campos, expiresAt, requiresAdditionalConfirmation } = raw;
  if (typeof proposalId !== "string" || !proposalId.trim() ||
      typeof kind !== "string" || !Object.hasOwn(fieldsByKind, kind) ||
      typeof resumen !== "string" || !resumen.trim() ||
      !campos || typeof campos !== "object" || Array.isArray(campos) ||
      typeof expiresAt !== "string" || !/(Z|[+]00:00)$/.test(expiresAt) || !Number.isFinite(Date.parse(expiresAt)) ||
      typeof requiresAdditionalConfirmation !== "boolean") return null;
  const data: CaptureAction["campos"] = {};
  const operation = kind as CaptureKind;
  for (const key of fieldsByKind[operation]) {
    const value = (campos as Record<string, unknown>)[key];
    if (value == null) continue;
    if (!(typeof value === "string" && value.trim()) && !(typeof value === "number" && Number.isFinite(value))) return null;
    data[key] = value;
  }
  if (!Object.keys(data).length) return null;
  return { type: "capture_proposal", proposalId, kind: operation, resumen, campos: data, expiresAt, requiresAdditionalConfirmation };
}

interface CaptureReceipt {
  receiptId: string;
  entityId: string;
  entityType: string;
}

export async function confirmCapture(action: CaptureAction, unusual: boolean,
  context: VitaRequestContext, channel: "voice" | "chat") {
  const { owner, signal, language } = context;
  if (!owner || (action.requiresAdditionalConfirmation && !unusual)) return "blocked";
  try {
    assertLegalConsentOwner(owner);
    await requireLegalConsent(channel, language, signal);
    assertLegalConsentOwner(owner);
    signal.throwIfAborted();
    if (!(Date.parse(action.expiresAt) > Date.now())) return "expired";
    const receipt = await apiFetch<CaptureReceipt>("/api/v1/vita/me/capture/confirm", {
      method: "POST", expectedUserId: owner, signal,
      body: { proposalId: action.proposalId, confirmed: true, confirmedUnusual: unusual },
    });
    assertLegalConsentOwner(owner);
    if (![receipt?.receiptId, receipt?.entityType, receipt?.entityId].every(v => typeof v === "string" && v.trim())) {
      throw new Error("VITA_MISSING_RECEIPT");
    }
    // La actualización es independiente del POST. Incluso si el módulo no
    // carga sin conexión, el usuario no debe repetir una escritura exitosa.
    void import("./vita-refresh").then(({ refreshVitaCapture }) =>
      refreshVitaCapture(owner, receipt.receiptId, action.kind)).catch(() => {});
    return "saved";
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 400 || error.status === 422) return "expired";
      if (error.status === 409 && !unusual) return "unusual";
      if ([401, 403, 404, 409].includes(error.status ?? 0)) return "blocked";
    }
    throw error;
  }
}
