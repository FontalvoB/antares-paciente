/**
 * Suplementos (P2 · 13, AWA-208): reglas puras sobre los datos del módulo de
 * medicamentos (`productType: "supplement"`). No inventa tomas: un día sin
 * registros queda «sin dato», nunca como omitido.
 */
import type { MedicationDose, MedicationEvent, MedicationTreatment } from "../../../utils/medicationsApi";
import { toLocalISODate } from "../../../utils/dates";

export type WeekDayState = "taken" | "partial" | "missed" | "today" | "none" | "future";
export type DoseState = "taken" | "due" | "upcoming" | "omitted";

export interface WeekDay {
  date: string;
  state: WeekDayState;
}

export interface WeekAdherence {
  days: WeekDay[];
  /** Tomadas / (tomadas + omitidas) en la semana; `null` sin registros. */
  percent: number | null;
}

export interface TodayDose {
  dose: MedicationDose;
  treatment: MedicationTreatment | undefined;
  state: DoseState;
}

/** Suplementos activos del paciente. Desde AWA-245 incluye las vitaminas que registra. */
export function activeSupplements(treatments: readonly MedicationTreatment[]): MedicationTreatment[] {
  return treatments.filter((item) => item.productType !== "medication" && item.status === "active");
}

/** Lunes de la semana de `today` (semana de lunes a domingo, como el mockup). */
function mondayOf(today: Date): Date {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Adherencia de la semana en curso a partir del historial de registros. */
export function weekAdherence(
  history: readonly MedicationEvent[],
  supplementIds: ReadonlySet<string>,
  today: Date,
): WeekAdherence {
  const todayKey = toLocalISODate(today);
  const start = mondayOf(today);
  let taken = 0;
  let omitted = 0;
  const days = Array.from({ length: 7 }, (_, index): WeekDay => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const date = toLocalISODate(day);
    if (date > todayKey) return { date, state: "future" };
    const events = history.filter((event) =>
      supplementIds.has(event.treatmentId) && toLocalISODate(new Date(event.occurredAt)) === date);
    const dayTaken = events.filter((event) => event.status === "taken").length;
    const dayOmitted = events.filter((event) => event.status === "omitted").length;
    taken += dayTaken;
    omitted += dayOmitted;
    const state: WeekDayState = dayTaken && dayOmitted ? "partial"
      : dayTaken ? "taken"
      : dayOmitted ? "missed"
      : date === todayKey ? "today"
      : "none";
    return { date, state };
  });
  return { days, percent: taken + omitted ? Math.round((taken / (taken + omitted)) * 100) : null };
}

/** Tomas de hoy de suplementos, por hora, con su estado accionable. */
export function todayDoses(
  doses: readonly MedicationDose[],
  treatments: readonly MedicationTreatment[],
  now: Date,
): TodayDose[] {
  const byId = new Map(activeSupplements(treatments).map((item) => [item.id, item]));
  return doses
    .filter((dose) => byId.has(dose.treatmentId) && dose.status !== "cancelled")
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .map((dose) => ({
      dose,
      treatment: byId.get(dose.treatmentId),
      state: dose.status === "taken" ? "taken"
        : dose.status === "omitted" ? "omitted"
        : Date.parse(dose.scheduledAt) <= now.getTime() ? "due"
        : "upcoming",
    }));
}

/** Tomas que faltan hoy (pendientes, vencidas o no). */
export function pendingCount(items: readonly TodayDose[]): number {
  return items.filter((item) => item.state === "due" || item.state === "upcoming").length;
}

export type DayPart = "morning" | "afternoon" | "night";

export interface DoseGroup {
  part: DayPart;
  items: TodayDose[];
}

const DAY_PARTS: readonly DayPart[] = ["morning", "afternoon", "night"];

/** Momento del día por la hora local: mañana 5–11, tarde 12–17, noche 18–4. */
export function dayPartOf(scheduledAt: string): DayPart {
  const hour = new Date(scheduledAt).getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "night";
}

/** Tomas de hoy agrupadas por momento del día (solo grupos con tomas). */
export function groupByDayPart(items: readonly TodayDose[]): DoseGroup[] {
  const groups = new Map<DayPart, TodayDose[]>();
  for (const item of items) {
    const part = dayPartOf(item.dose.scheduledAt);
    groups.set(part, [...(groups.get(part) ?? []), item]);
  }
  return DAY_PARTS.filter((part) => groups.has(part)).map((part) => ({ part, items: groups.get(part)! }));
}

/** Avance real de hoy: tomas registradas como tomadas sobre las programadas. */
export function todayProgress(items: readonly TodayDose[]): { taken: number; total: number } {
  return { taken: items.filter((item) => item.state === "taken").length, total: items.length };
}

/** Siguiente toma por registrar: primero la vencida más antigua, luego la próxima. */
export function nextDose(items: readonly TodayDose[]): TodayDose | undefined {
  return items.find((item) => item.state === "due") ?? items.find((item) => item.state === "upcoming");
}
