import {
  eyedropOutline, footstepsOutline, heart, moonOutline, pulseOutline,
  scaleOutline, thermometerOutline, waterOutline,
} from "ionicons/icons";
import type { UnitPrefs } from "./unit-prefs";
import { displayUnit } from "./unit-prefs";
import { VITAL_METRIC_IDS } from "./vitals-store";
import type { VitalMetric } from "./vitals-store";

/** Ícono y nombre corto de cada tab. El nombre completo vive en `VITAL_METRICS`. */
export const VITAL_TABS: Readonly<Record<VitalMetric, { icon: string; short: string }>> = {
  heartRate: { icon: heart, short: "Frecuencia" },
  bloodPressure: { icon: pulseOutline, short: "Presión" },
  oxygen: { icon: waterOutline, short: "Oxígeno" },
  steps: { icon: footstepsOutline, short: "Pasos" },
  sleep: { icon: moonOutline, short: "Sueño" },
  weight: { icon: scaleOutline, short: "Peso" },
  temperature: { icon: thermometerOutline, short: "Temperatura" },
  glucose: { icon: eyedropOutline, short: "Glucosa" },
};

/**
 * Mediciones con tab propio. El peso vive en Salud (AWA-217): sus datos se
 * siguen guardando y sincronizando aquí, pero se consultan allí.
 */
export const VITAL_TAB_IDS: readonly VitalMetric[] = VITAL_METRIC_IDS.filter(id => id !== "weight");

export interface ChartScale {
  /** Amplitud mínima del eje: un cambio pequeño se ve pequeño. */
  minSpan: number;
  /** Pasos posibles del eje, de menor a mayor. */
  steps: readonly number[];
  /** Tope físico de la medida. */
  max?: number;
  /** El eje nace en cero: son totales. */
  zero?: boolean;
}

/** `line`: lecturas en el tiempo; `pair`: dos valores de una misma toma; `bars`: totales del día. */
export interface VitalChartSpec extends ChartScale { kind: "line" | "pair" | "bars" }

const CHARTS: Readonly<Record<VitalMetric, VitalChartSpec>> = {
  heartRate: { kind: "line", minSpan: 40, steps: [20] },
  bloodPressure: { kind: "pair", minSpan: 60, steps: [20, 40, 50, 100] },
  oxygen: { kind: "line", minSpan: 10, steps: [5, 10, 20, 25], max: 100 },
  steps: { kind: "bars", minSpan: 4000, steps: [1000, 2500, 5000, 10_000, 25_000, 50_000], zero: true },
  sleep: { kind: "bars", minSpan: 8, steps: [2, 3, 4, 6], max: 24, zero: true },
  weight: { kind: "line", minSpan: 8, steps: [2, 5, 10, 20, 50] },
  temperature: { kind: "line", minSpan: 3, steps: [1, 2, 5, 10] },
  glucose: { kind: "line", minSpan: 40, steps: [20, 50, 100, 200] },
};

/** La misma amplitud física en la otra unidad, con pasos redondos para ella. */
const CONVERTED: Readonly<Record<string, Pick<ChartScale, "minSpan" | "steps">>> = {
  lb: { minSpan: 16, steps: [5, 10, 20, 50, 100] },
  "°F": { minSpan: 5, steps: [2, 5, 10, 20] },
  "mmol/L": { minSpan: 2.5, steps: [1, 2, 5, 10] },
};

export function vitalChart(metric: VitalMetric, prefs: UnitPrefs): VitalChartSpec {
  return { ...CHARTS[metric], ...CONVERTED[displayUnit(metric, prefs)] };
}
