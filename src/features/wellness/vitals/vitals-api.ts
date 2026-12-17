import { apiFetch, apiGet } from "../../../utils/apiClient";
import { loadVitals, validVitalValue, VITAL_METRIC_IDS, VITAL_SOURCES } from "./vitals-store";
import type { VitalMetric, VitalReading, Vitals, VitalSource, VitalValue } from "./vitals-store";
import { recordPilotEvent } from "../analytics/pilot-analytics";

const endpoint = "/api/v1/me/vitals";
/** Llegaron lecturas de Apple Salud: Vitales vuelve a pedir el historial. */
export const VITALS_CHANGED_EVENT = "wellness-vitals-changed";
export const vitalsApiEnabled = import.meta.env.VITE_WELLNESS_VITALS_API_ENABLED !== "false";

export type VitalCapture = {
  id: string;
  metric: VitalMetric;
  value: number;
  diastolic?: number;
  source: VitalSource | "health-connect";
  observedAt: string;
  device?: string;
  note?: string;
};

type ServerReading = {
  value: number;
  diastolic: number | null;
  source: string;
  sourceChannel: string | null;
  measuredAt: string;
  timezoneOffset: number;
  device: string | null;
  note: string | null;
};

type ServerDay = {
  metric: VitalMetric;
  date: string;
  current: ServerReading;
  previous: ServerReading[];
};

export function captureVital(
  metric: VitalMetric, value: VitalValue, source: VitalCapture["source"],
  observedAt: string, id: string = crypto.randomUUID(), extras?: { device?: string; note?: string },
): VitalCapture {
  return {
    id, metric, source, observedAt, ...extras,
    ...(typeof value === "number" ? { value } : { value: value.systolic, diastolic: value.diastolic }),
  };
}

// AWA-170: métrica y canal de captura → dimensiones `tipo` y `origen` del catálogo de analítica.
const PILOT_TYPE = {
  heartRate: "heart_rate", bloodPressure: "blood_pressure", oxygen: "spo2", steps: "steps",
  sleep: "sleep", weight: "weight", temperature: "temperature", glucose: "glucose",
} as const satisfies Record<VitalMetric, string>;
const PILOT_ORIGIN = {
  manual: "manual", apple: "apple_health", "health-connect": "health_connect", watch: "ble",
} as const satisfies Record<VitalCapture["source"], string>;

/**
 * Cuenta una medición guardada, sin valor, unidad, dispositivo ni nota. Un registro del
 * formulario es `manual` aunque la persona indique el aparato con el que midió.
 */
export function recordPilotVital(metric: VitalMetric, source: VitalCapture["source"], captureId: string, owner?: string) {
  recordPilotEvent({
    name: "medicion_registrada",
    properties: { tipo: PILOT_TYPE[metric], origen: PILOT_ORIGIN[source] },
  }, `medicion:${captureId}`, owner);
}

export function putVital(owner: string, capture: VitalCapture, signal?: AbortSignal) {
  return apiFetch<void>(endpoint, { method: "PUT", body: capture, expectedUserId: owner, signal });
}

export async function fetchVitals(owner: string, signal?: AbortSignal): Promise<{ vitals: Vitals; today: string }> {
  const { today, days } = await apiGet<{ today: string; days: ServerDay[] }>(endpoint, { expectedUserId: owner, signal });
  const vitals: Vitals = {};
  const reading = (metric: VitalMetric, row: ServerReading): VitalReading => ({
    value: metric === "bloodPressure" && row.diastolic !== null
      ? { systolic: row.value, diastolic: row.diastolic } : row.value,
    source: row.sourceChannel === "app_manual" ? "manual" : row.source,
    measuredAt: new Date(row.measuredAt).toISOString(),
    timezoneOffset: row.timezoneOffset,
    device: row.device ?? undefined,
    note: row.note ?? undefined,
  });
  for (const day of days) {
    if (!VITAL_METRIC_IDS.includes(day.metric)) continue;
    (vitals[day.metric] ??= {})[day.date] = {
      date: day.date, ...reading(day.metric, day.current),
      previous: day.previous.map(item => reading(day.metric, item)),
    };
  }
  return { vitals, today };
}

/** ID determinista limitado a un registro de la misma cuenta, incluso tras un reintento. */
export async function vitalCaptureId(parts: readonly unknown[]) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  const bytes = new Uint8Array(digest, 0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function importLocalVitals(owner: string, signal: AbortSignal) {
  const key = "wellness.vitals.v1." + encodeURIComponent(owner);
  const snapshot = localStorage.getItem(key);
  if (snapshot === null) return;
  const previous = loadVitals(owner);
  if (Object.keys(previous).some(key => !VITAL_METRIC_IDS.includes(key as VitalMetric)))
    throw new Error("Tipo de medición local desconocido");
  for (const metric of VITAL_METRIC_IDS) {
    for (const day of Object.values(previous[metric] ?? {})) {
      for (const row of [...day.previous].reverse().concat(day)) {
        signal.throwIfAborted();
        if (!Object.hasOwn(VITAL_SOURCES, row.source) || !validVitalValue(metric, row.value))
          throw new Error("Medición local no válida");
        const observedAt = new Date(row.measuredAt).toISOString();
        const source = row.source as VitalSource;
        const values = typeof row.value === "number" ? [row.value] : [row.value.systolic, row.value.diastolic];
        const id = await vitalCaptureId(["local-v1", owner, metric, ...values, source, observedAt]);
        await putVital(owner, captureVital(metric, row.value, source, observedAt, id), signal);
      }
    }
  }
  signal.throwIfAborted();
  if (localStorage.getItem(key) === snapshot) localStorage.removeItem(key);
}
