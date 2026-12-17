import type { MeasurementItemDto } from "../../../services/measurements/types";
import { heightToMeters } from "../../../utils/body-composition";
import { measurementReadings, resolveByDate, type BodyReading } from "./body-precedence";

/** Códigos que Salud lee de `GET /api/v1/me/measurements` (fase 1: solo lectura). */
export const HEALTH_MEASUREMENT_CODES = ["weight", "height", "waist", "hip", "wrist", "body_fat"] as const;

export type MeasureId = "waist" | "hip" | "wrist" | "body_fat";

export interface MeasureRow {
  id: MeasureId;
  latest: BodyReading | null;
  /** Cambio frente a la lectura más antigua de los 30 días previos al último dato. */
  change: number | null;
}

export interface WaistHipRatio {
  value: number;
  /** Límite de referencia de la OMS según el sexo del objetivo; null si no se conoce. */
  limit: number | null;
  within: boolean | null;
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

/** Longitudes a cm (el catálogo guarda cm; se aceptan mm y m). */
function toCm(item: MeasurementItemDto): MeasurementItemDto {
  // Código y símbolo por separado: juntos, «m m» no se reconocía como metros.
  const units = [item.unitCode, item.unitSymbol].map((unit) => unit?.trim().toLowerCase()).filter(Boolean);
  if (units.includes("mm")) return { ...item, value: item.value / 10 };
  if (units.length && units.every((unit) => unit === "m") && item.value < 3) return { ...item, value: item.value * 100 };
  return item;
}

function change(series: readonly BodyReading[]): number | null {
  const latest = series.at(-1);
  if (!latest) return null;
  const from = dayNumber(latest.date) - 30;
  const base = series.find((reading) => reading !== latest && dayNumber(reading.date) >= from);
  return base ? Math.round((latest.value - base.value) * 10) / 10 : null;
}

/**
 * Filas de Medidas: cintura y cadera primero, luego muñeca y % de grasa. La
 * cintura junta el cierre del día (Motor) y las mediciones clínicas con la
 * regla común; las demás solo existen en las mediciones clínicas.
 */
export function buildMeasures({ items, waist, sex }: {
  items: readonly MeasurementItemDto[] | undefined;
  /** Cintura ya resuelta por día (`bodyDays().waistCm`). */
  waist: readonly BodyReading[];
  sex: "F" | "M" | null;
}) {
  const lengths = (items ?? []).map((item) => (["hip", "wrist"].includes(item.metricCode?.trim().toLowerCase()) ? toCm(item) : item));
  const series: Record<MeasureId, BodyReading[]> = {
    waist: [...waist],
    hip: resolveByDate(measurementReadings(lengths, "hip")),
    wrist: resolveByDate(measurementReadings(lengths, "wrist")),
    body_fat: resolveByDate(measurementReadings(items, "body_fat")),
  };
  const rows: MeasureRow[] = (["waist", "hip", "wrist", "body_fat"] as const).map((id) => ({
    id, latest: series[id].at(-1) ?? null, change: change(series[id]),
  }));
  return { rows, ratio: waistHipRatio(rows[0].latest, rows[1].latest, sex) };
}

/** Índice cintura/cadera solo con las dos medidas a menos de 30 días de distancia. */
export function waistHipRatio(waist: BodyReading | null, hip: BodyReading | null, sex: "F" | "M" | null): WaistHipRatio | null {
  if (!waist || !hip || hip.value <= 0) return null;
  if (Math.abs(dayNumber(waist.date) - dayNumber(hip.date)) >= 30) return null;
  const value = Math.round(waist.value / hip.value * 100) / 100;
  const limit = sex === "M" ? 0.9 : sex === "F" ? 0.85 : null;
  return { value, limit, within: limit === null ? null : value < limit };
}

/** Estatura clínica más reciente de `/me/measurements`, en metros. */
export function measuredHeightM(items: readonly MeasurementItemDto[] | undefined): number | null {
  const rows = (items ?? []).filter((item) => item.metricCode?.trim().toLowerCase() === "height" && item.status !== "superseded");
  const latest = rows.sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
  return heightToMeters(latest);
}
