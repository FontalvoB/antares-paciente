import {
  batteryDeadOutline,
  flashOutline,
  moonOutline,
  restaurantOutline,
  syncOutline,
  waterOutline,
} from "ionicons/icons";
import { ApiError } from "../../../utils/apiClient";
import type { EffectRequest } from "../../../utils/medicationMonitoringApi";

/** Atajos de la hoja de Inicio. El texto es la clave i18n y lo que se envía (traducido). */
export const SYMPTOM_PRESETS = [
  { label: "Dolor de cabeza", icon: flashOutline },
  { label: "Fatiga", icon: batteryDeadOutline },
  { label: "Mareo", icon: syncOutline },
  { label: "Náuseas", icon: waterOutline },
  { label: "Hambre", icon: restaurantOutline },
  { label: "Insomnio", icon: moonOutline },
] as const;

export type SymptomSeverity = EffectRequest["severity"];

/** Escala corta de autopercepción. No es una valoración clínica. */
export const SYMPTOM_SEVERITIES = [
  { value: "mild", label: "Leve", hint: "Apenas molesta", level: 1 },
  { value: "moderate", label: "Moderado", hint: "Interfiere en tu día", level: 2 },
  { value: "severe", label: "Intenso", hint: "Te cuesta seguir", level: 3 },
] as const satisfies readonly { value: SymptomSeverity; label: string; hint: string; level: number }[];

export const severityLabel = (value: SymptomSeverity) =>
  SYMPTOM_SEVERITIES.find((option) => option.value === value)?.label ?? "Leve";

export type SymptomSaveFailure = "offline" | "timeout" | "generic";

/** Separa "sin señal" y "sin respuesta" del resto para dar un mensaje útil. */
export function classifySaveFailure(error: unknown, online: boolean): SymptomSaveFailure {
  if (!online) return "offline";
  if (error instanceof ApiError) {
    if (error.errorType === "network") return "offline";
    if (error.errorType === "TIMEOUT") return "timeout";
  }
  return "generic";
}

export const SAVE_FAILURE_COPY: Record<SymptomSaveFailure, string> = {
  offline: "Sin conexión. Tu reporte sigue aquí; envíalo cuando vuelva la señal.",
  timeout: "No recibimos respuesta. Tu reporte sigue aquí; inténtalo de nuevo.",
  generic: "No pudimos enviar el reporte. Inténtalo de nuevo.",
};
