import { apiFetch } from "./apiClient";

/**
 * Resúmenes que calcula el servidor para las vistas Síntomas y Suplementos. La app solo los dibuja:
 * describen lo que la persona registró y no son una valoración clínica.
 */
const root = "/api/v1/me/medications";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type EffectSeverity = "mild" | "moderate" | "severe";
export type EffectStatus = "open" | "follow_up" | "resolved";

export interface EffectSymptomStat { symptom: string; count: number; lastSeverity: EffectSeverity; peakSeverity: EffectSeverity; lastAt: string }
/** Semana de lunes a domingo; `avgLevel` va de 1 (leve) a 3 (intenso). */
export interface EffectWeek { from: string; count: number; avgLevel: number | null; peak: EffectSeverity | null }
export interface EffectTreatmentStat { treatmentId: string; name: string; count: number }
export interface EffectRecent {
  id: string; symptom: string; symptoms?: string[]; severity: EffectSeverity; status: EffectStatus; occurredAt: string;
  treatmentName: string | null; followUps: number; teamNote: string | null; teamNoteAt: string | null;
}
/** AWA-246: el mes en curso desde `from` (día 1, hora local) hasta hoy. */
export interface EffectMonth {
  from: string;
  reports: number;
  /** Días distintos con al menos un reporte. */
  days: number;
  severe: number;
  topSymptoms: string[];
  /** Reportes del mes anterior en el mismo tramo de días. */
  previousReports: number;
}
export interface EffectInsights {
  today: string;
  total: number;
  last30Days: number;
  open: number;
  followUp: number;
  resolved: number;
  lastReportAt: string | null;
  daysSinceLast: number | null;
  /** Últimos 14 días contra los 14 anteriores. `null` si no hubo reportes en ninguno. */
  trend: "more" | "fewer" | "same" | null;
  last14Days: number;
  previous14Days: number;
  severityLast30Days: { mild: number; moderate: number; severe: number };
  topSymptoms: EffectSymptomStat[];
  weeks: EffectWeek[];
  treatments: EffectTreatmentStat[];
  recent: EffectRecent[];
  /** El servidor lee como máximo los 100 reportes más recientes: con 100 los recuentos pueden quedarse cortos. */
  truncated: boolean;
  /** AWA-246: opcional; un servidor anterior no lo envía. */
  month?: EffectMonth;
  /** AWA-246: síntomas que la persona ya usó, del más reciente al más antiguo (hasta 30). */
  knownSymptoms?: string[];
}

export type SupplementDayState = "taken" | "partial" | "missed" | "today" | "none";
export interface SupplementDay { date: string; scheduled: number; due: number; taken: number; omitted: number; unrecorded: number; state: SupplementDayState }
/** `percent` = tomadas / (tomadas + omitidas): un día sin registro nunca cuenta como omitido. */
export interface SupplementWindow { taken: number; omitted: number; unrecorded: number; percent: number | null }
export interface SupplementStat {
  treatmentId: string; name: string; unit: string; dosage: number; taken: number; omitted: number; percent: number | null;
  lastTakenAt: string | null; todayScheduled: number; todayTaken: number; tracked: boolean;
  daysRemaining: number | null; expiresOn: string | null; lowStock: boolean;
}
export interface SupplementInsights {
  today: string;
  activeCount: number;
  last7Days: SupplementWindow;
  last28Days: SupplementWindow;
  currentStreak: number;
  bestStreak: number;
  onTimePercent: number | null;
  todayScheduled: number;
  todayTaken: number;
  days: SupplementDay[];
  supplements: SupplementStat[];
}

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const date = (value: unknown): value is string => typeof value === "string" && DATE.test(value);
const nullableNumber = (value: unknown) => value === null || finite(value);

export function isEffectInsights(value: EffectInsights | null | undefined): value is EffectInsights {
  return Boolean(value && date(value.today) && finite(value.total) && finite(value.last30Days) && finite(value.open)
    && finite(value.followUp) && finite(value.resolved) && Array.isArray(value.topSymptoms) && Array.isArray(value.weeks)
    && value.weeks.every((week) => date(week?.from) && finite(week.count)) && Array.isArray(value.treatments)
    && Array.isArray(value.recent) && value.recent.every((item) => typeof item?.id === "string" && typeof item.symptom === "string")
    && value.severityLast30Days && finite(value.severityLast30Days.mild));
}

export function isSupplementInsights(value: SupplementInsights | null | undefined): value is SupplementInsights {
  return Boolean(value && date(value.today) && finite(value.activeCount) && finite(value.currentStreak) && finite(value.bestStreak)
    && nullableNumber(value.onTimePercent) && value.last7Days && value.last28Days && nullableNumber(value.last28Days.percent)
    && Array.isArray(value.days) && value.days.every((day) => date(day?.date) && finite(day.taken))
    && Array.isArray(value.supplements) && value.supplements.every((item) => typeof item?.treatmentId === "string" && typeof item.name === "string"));
}

const texts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/**
 * Los campos nuevos de AWA-246 son opcionales: si llegan mal formados se descartan
 * sin invalidar el resto del resumen.
 */
export function sanitizeEffectInsights(value: EffectInsights): EffectInsights {
  const { month, knownSymptoms, ...rest } = value;
  const validMonth = month && date(month.from) && finite(month.reports) && finite(month.days) && finite(month.severe)
    && finite(month.previousReports) && texts(month.topSymptoms) ? month : undefined;
  return {
    ...rest,
    recent: rest.recent.map(({ symptoms, ...item }) =>
      texts(symptoms) && symptoms.length > 0 ? { ...item, symptoms } : item),
    ...(validMonth ? { month: validMonth } : {}),
    ...(texts(knownSymptoms) ? { knownSymptoms: knownSymptoms.slice(0, 30) } : {}),
  };
}

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export async function fetchMyEffectInsights(owner: string, signal?: AbortSignal): Promise<EffectInsights> {
  const result = await apiFetch<EffectInsights>(`${root}/effects/summary?timeZone=${encodeURIComponent(zone())}`, { signal, expectedUserId: owner });
  if (!isEffectInsights(result)) throw new Error("Resumen de síntomas no válido");
  return sanitizeEffectInsights(result);
}

export async function fetchMySupplementInsights(owner: string, signal?: AbortSignal): Promise<SupplementInsights> {
  const result = await apiFetch<SupplementInsights>(`${root}/supplements/summary?timeZone=${encodeURIComponent(zone())}`, { signal, expectedUserId: owner });
  if (!isSupplementInsights(result)) throw new Error("Resumen de suplementos no válido");
  return result;
}
