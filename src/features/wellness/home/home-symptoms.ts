import {
  batteryDeadOutline,
  flashOutline,
  moonOutline,
  restaurantOutline,
  syncOutline,
  waterOutline,
} from "ionicons/icons";
import { ApiError } from "../../../utils/apiClient";
import en from "../../../i18n/en.json";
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

/**
 * Nombres de los atajos en los dos idiomas: un síntoma guardado en inglés
 * («Headache») sigue siendo el atajo aunque hoy la app esté en español.
 */
export const PRESET_NAMES: readonly string[] = SYMPTOM_PRESETS.flatMap((preset) => {
  const english = (en as Record<string, string>)[preset.label];
  return english ? [preset.label, english] : [preset.label];
});

/** El atajo (clave en español) que corresponde a un texto, si lo hay. */
export const presetFor = (text: string) =>
  SYMPTOM_PRESETS.find((preset) =>
    sameSymptom(preset.label, text) || sameSymptom((en as Record<string, string>)[preset.label] ?? "", text));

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

/* ------------------------------------------------- Varios síntomas (AWA-246) */

/** Límites del contrato: hasta 10 síntomas de 1–100 caracteres. */
export const MAX_SYMPTOMS = 10;
export const SYMPTOM_MAX_LENGTH = 100;
/** `symptom` une la lista con ", ": un servidor anterior solo acepta 200 caracteres. */
export const JOINED_SYMPTOMS_MAX = 200;

export const sameSymptom = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
export const cleanSymptom = (text: string) => text.replace(/\s+/g, " ").trim();
export const joinSymptoms = (list: readonly string[]) => list.join(", ");

/** Lo que se muestra de un reporte: los reportes anteriores solo traen `symptom`. */
export const reportSymptoms = (report: { symptom: string; symptoms?: string[] }) =>
  report.symptoms?.length ? joinSymptoms(report.symptoms) : report.symptom;

/** Marca o desmarca un síntoma sin distinguir mayúsculas. */
export function toggleSymptomIn(list: readonly string[], label: string): string[] {
  return list.some((item) => sameSymptom(item, label))
    ? list.filter((item) => !sameSymptom(item, label))
    : [...list, label];
}

/** Agrega un síntoma escrito si no está ya en la lista. */
export function addSymptom(list: readonly string[], text: string): string[] {
  const value = cleanSymptom(text);
  if (!value || list.some((item) => sameSymptom(item, value))) return [...list];
  return [...list, value];
}

export type SymptomListProblem = "missing" | "too-many" | "too-long";

/** Por qué no se puede enviar la selección, o `null` si cabe en el contrato. */
export function symptomListProblem(list: readonly string[]): SymptomListProblem | null {
  if (list.length === 0) return "missing";
  if (list.length > MAX_SYMPTOMS) return "too-many";
  if (list.some((item) => item.length > SYMPTOM_MAX_LENGTH) || joinSymptoms(list).length > JOINED_SYMPTOMS_MAX)
    return "too-long";
  return null;
}

export const SYMPTOM_LIST_COPY: Record<SymptomListProblem, string> = {
  missing: "Elige o escribe qué sientes.",
  "too-many": "Puedes enviar hasta 10 síntomas por reporte.",
  "too-long": "Tu selección es muy larga. Quita algún síntoma o acórtalo.",
};

/**
 * Síntomas propios para volver a usar: los que la persona ya reportó y no son
 * atajos (comparando con la clave en español y con su traducción).
 */
export function customSymptoms(known: readonly string[] | undefined, presets: readonly string[]): string[] {
  const result: string[] = [];
  for (const item of known ?? []) {
    const value = cleanSymptom(item);
    if (!value || value.length > SYMPTOM_MAX_LENGTH || presets.some((preset) => sameSymptom(preset, value))) continue;
    if (!result.some((existing) => sameSymptom(existing, value))) result.push(value);
  }
  return result;
}
