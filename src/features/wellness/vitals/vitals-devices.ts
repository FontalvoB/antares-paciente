import type { SampleSnapshot } from "../../../devices/sample-store";
import { toLocalISODate } from "../../../utils/dates";
import type { HealthSample } from "../../../devices/types";
import type { DeviceMetricsInput } from "../../../services/program/metrics-history-service";
import {
  hasWellnessConsent,
  readWellnessConsent,
} from "../privacy/privacy-consent-store";
import { captureVital, putVital, recordPilotVital, vitalCaptureId, vitalsApiEnabled } from "./vitals-api";
import type { VitalCapture } from "./vitals-api";
import { validVitalValue } from "./vitals-store";
import type { VitalMetric, VitalValue } from "./vitals-store";

const pointMetrics = {
  heart_rate: ["heartRate", "bpm"],
  spo2: ["oxygen", "%"],
  blood_pressure: ["bloodPressure", "mmHg"],
  temperature: ["temperature", "°C"],
  glucose: ["glucose", "mg/dL"],
} as const;

type Origin = Extract<VitalCapture["source"], "watch" | "apple" | "health-connect">;

export function canSyncDeviceVitals(owner: string) {
  return vitalsApiEnabled && hasWellnessConsent("sensitive-data", owner);
}

export async function syncDeviceVital(
  owner: string, metric: VitalMetric, value: VitalValue, source: Origin,
  timestamp: number, device?: string, signal?: AbortSignal,
) {
  if (!canSyncDeviceVitals(owner) || !validVitalValue(metric, value) || !Number.isFinite(timestamp)
      || timestamp < 0 || timestamp > Date.now() + 5 * 60_000) return;
  const observedAt = new Date(timestamp).toISOString();
  const id = await vitalCaptureId(["device-v1", owner, metric, value, source, observedAt, device ?? ""]);
  if (!canSyncDeviceVitals(owner)) return;
  if (source === "apple" && !readWellnessConsent("apple-health", owner)) return;
  await putVital(owner, captureVital(metric, value, source, observedAt, id, { device: device?.slice(0, 120) }), signal);
  // Los totales y el último punto del día se actualizan en cada sincronización: se cuenta una medición
  // por métrica, canal y día local, no cada actualización.
  recordPilotVital(metric, source, `device:${source}:${metric}:${toLocalISODate(new Date(timestamp))}`, owner);
}

/**
 * AWA-153: un dato de Apple Salud. Las muestras llevan el UUID de Salud como ID; los totales diarios,
 * el mismo ID determinista que `syncDeviceVital`, así un total ya enviado no se repite. Los errores
 * del servidor (409 incluido) llegan a quien llama, que decide si el ancla avanza.
 */
export async function syncAppleVital(
  owner: string, item: { metric: VitalMetric; value: VitalValue; at: number; id?: string; device?: string },
  signal?: AbortSignal,
): Promise<boolean> {
  const allowed = () => canSyncDeviceVitals(owner) && Boolean(readWellnessConsent("apple-health", owner));
  if (!allowed() || !validVitalValue(item.metric, item.value) || !Number.isFinite(item.at)
      || item.at < 0 || item.at > Date.now() + 5 * 60_000) return false;
  const observedAt = new Date(item.at).toISOString();
  const id = item.id ?? await vitalCaptureId(["device-v1", owner, item.metric, item.value, "apple", observedAt, item.device ?? ""]);
  if (!allowed()) return false;
  await putVital(owner, captureVital(item.metric, item.value, "apple", observedAt, id, { device: item.device?.slice(0, 120) }), signal);
  recordPilotVital(item.metric, "apple", `device:apple:${item.metric}:${toLocalISODate(new Date(item.at))}`, owner);
  return true;
}

export function watchPointsForSync(snapshot: SampleSnapshot): HealthSample[] {
  const days = new Map<string, HealthSample>();
  for (const sample of [...snapshot.history, ...Object.values(snapshot.latest)]) {
    if (!Object.hasOwn(pointMetrics, sample.metric) || !Number.isFinite(sample.ts)) continue;
    const key = sample.metric + ":" + toLocalISODate(new Date(sample.ts));
    const current = days.get(key);
    if (!current || sample.ts >= current.ts) days.set(key, sample);
  }
  return [...days.values()].sort((a, b) => a.ts - b.ts);
}

export async function syncWatchPoint(owner: string, sample: HealthSample) {
  if (!Object.hasOwn(pointMetrics, sample.metric)) return;
  const [metric, unit] = pointMetrics[sample.metric as keyof typeof pointMetrics];
  if (unit !== sample.unit) return;
  const value = metric === "bloodPressure" && sample.value2 !== undefined
    ? { systolic: sample.value, diastolic: sample.value2 } : sample.value;
  await syncDeviceVital(owner, metric, value, "watch", sample.ts, sample.deviceId);
}

export async function syncVitalTotals(
  owner: string, input: DeviceMetricsInput, source: Origin, device?: string, signal?: AbortSignal,
) {
  if (!input.recordedAt || !canSyncDeviceVitals(owner)) return;
  const recordedAt = Date.parse(input.recordedAt);
  // Totales diarios ya usan una marca de agregación (no una captura puntual).
  // Mientras no llegue esa hora, anclamos el acumulado al inicio del día.
  const now = new Date();
  const at = recordedAt > +now
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() : recordedAt;
  if (input.steps !== undefined) await syncDeviceVital(owner, "steps", input.steps, source, at, device, signal);
  if (input.sleepMinutes !== undefined)
    await syncDeviceVital(owner, "sleep", input.sleepMinutes / 60, source, at, device, signal);
}
