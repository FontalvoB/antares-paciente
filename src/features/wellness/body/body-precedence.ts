import type { MeasurementItemDto } from "../../../services/measurements/types";
import type { MetricsHistoryDto } from "../../../services/program/types";
import { isSupersededMeasurement } from "../../../utils/measurement-source";

/**
 * Una sola regla para las medidas del cuerpo (AWA-217). Salud y Progreso leen
 * peso y cintura de dos almacenes (los cierres del Motor 365 y las mediciones
 * clínicas). Para que nunca muestren números distintos del mismo día, los dos
 * pasan por `resolveByDate`:
 *
 * 1. En cada fecha gana la medida de mayor confianza: equipo de salud o
 *    laboratorio, luego dispositivo, luego la persona (cierre del día o anotada
 *    por ella), y al final el peso inicial del plan.
 * 2. Dentro de la misma confianza gana la más reciente (`observedAt`); sin hora,
 *    la que llegó después (por eso el Motor se pasa después del caché local).
 */

export type BodyOrigin = "team" | "lab" | "device" | "patient" | "close-day" | "plan";

export interface BodyReading {
  /** Día local `yyyy-mm-dd`. */
  date: string;
  value: number;
  origin: BodyOrigin;
  /** Instante ISO de la toma, si se conoce (desempata dentro de la misma confianza). */
  observedAt?: string;
}

export const ORIGIN_RANK: Readonly<Record<BodyOrigin, number>> = {
  team: 3, lab: 3, device: 2, patient: 1, "close-day": 1, plan: 0,
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const valid = (reading: BodyReading) =>
  DAY.test(reading.date) && typeof reading.value === "number" && Number.isFinite(reading.value) && reading.value > 0;

/** Una lectura por fecha, de la más antigua a la más reciente. */
export function resolveByDate(readings: readonly BodyReading[]): BodyReading[] {
  const byDate = new Map<string, BodyReading>();
  for (const reading of readings) {
    if (!valid(reading)) continue;
    const held = byDate.get(reading.date);
    if (!held || wins(reading, held)) byDate.set(reading.date, reading);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function wins(next: BodyReading, held: BodyReading) {
  const rank = ORIGIN_RANK[next.origin] - ORIGIN_RANK[held.origin];
  if (rank !== 0) return rank > 0;
  const a = next.observedAt ? Date.parse(next.observedAt) : NaN;
  const b = held.observedAt ? Date.parse(held.observedAt) : NaN;
  if (Number.isFinite(a) && Number.isFinite(b) && a !== b) return a > b;
  return true;
}

/** Origen de una medición clínica (`GET /api/v1/me/measurements`). */
export function measurementOrigin(item: Pick<MeasurementItemDto, "source" | "sourceChannel" | "reportedBy">): BodyOrigin {
  const source = item.source?.trim().toLowerCase();
  if (item.sourceChannel === "lab" || source === "lab") return "lab";
  const who = item.reportedBy ?? (item.sourceChannel === "device" ? "device" : source);
  if (who === "device") return "device";
  if (who === "patient" || who === "mobile") return "patient";
  return "team";
}

/** Día local de un instante ISO (las mediciones traen offset). */
export function localDay(iso: string): string | null {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const date = new Date(time);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Lecturas de un código desde `/me/measurements` (sin las reemplazadas). */
export function measurementReadings(items: readonly MeasurementItemDto[] | undefined, code: string): BodyReading[] {
  return (items ?? []).flatMap((item) => {
    if (item.metricCode?.trim().toLowerCase() !== code || isSupersededMeasurement(item)) return [];
    const date = localDay(item.observedAt);
    return date ? [{ date, value: item.value, origin: measurementOrigin(item), observedAt: item.observedAt }] : [];
  });
}

/** Lecturas de un código desde `/me/metrics-history` (serie clínica sin origen por punto: la registra el equipo). */
export function historyReadings(history: MetricsHistoryDto | undefined, code: string): BodyReading[] {
  const metrics = Array.isArray(history?.metrics) ? history.metrics : [];
  const series = metrics.find((metric) => metric.code?.toLowerCase() === code);
  return (series?.points ?? []).map((point) => ({ date: point.date, value: point.value, origin: "team" as const }));
}

/** Lecturas del cierre del día (Motor 365 o caché local). */
export function closeDayReadings(
  logs: readonly { date: string; weightKg?: number | null; waistCm?: number | null }[] | undefined,
  metric: "weightKg" | "waistCm",
): BodyReading[] {
  return (logs ?? []).flatMap((log) => {
    const value = log[metric];
    return typeof value === "number" ? [{ date: log.date, value, origin: "close-day" as const }] : [];
  });
}

/**
 * Peso y cintura por día con la regla común. Progreso la usa para corregir los
 * valores de sus días; Salud, para su serie y su último dato.
 */
export function bodyDays({ logs, history, measurements }: {
  logs?: readonly { date: string; weightKg?: number | null; waistCm?: number | null }[];
  history?: MetricsHistoryDto;
  measurements?: readonly MeasurementItemDto[];
}) {
  return {
    weightKg: resolveByDate([
      ...historyReadings(history, "weight"), ...measurementReadings(measurements, "weight"), ...closeDayReadings(logs, "weightKg"),
    ]),
    waistCm: resolveByDate([
      ...historyReadings(history, "waist"), ...measurementReadings(measurements, "waist"), ...closeDayReadings(logs, "waistCm"),
    ]),
  };
}
