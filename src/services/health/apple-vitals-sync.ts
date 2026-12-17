import type { VitalMetric, VitalValue } from "../../features/wellness/vitals/vitals-store";
import { toLocalISODate } from "../../utils/dates";
import type { AnchoredPage, AnchoredSample } from "./health-service";

/**
 * AWA-153 fase 1: Apple Salud → Vitales, en primer plano.
 *
 * Por cada tipo se leen las muestras nuevas desde su ancla, se envían una por una y el ancla solo
 * avanza cuando el servidor confirmó toda la página (204, o 409 si ese ID ya existía con otros datos).
 * Si un envío falla de otro modo, el ancla no se mueve y la próxima apertura reintenta la página:
 * es seguro porque cada envío es idempotente por ID.
 */
export const APPLE_VITAL_TYPES = [
  "heartRate", "bloodPressure", "oxygen", "weight", "temperature", "glucose", "steps", "sleep",
] as const satisfies readonly VitalMetric[];
export type AppleVitalType = (typeof APPLE_VITAL_TYPES)[number];

/** DISENO §4.3: lo que esta app escriba algún día en Salud no vuelve a entrar. */
export const OWN_BUNDLE = "ai.agenticwellness.app";
/** DISENO §4.6: marca del dato escrito a mano en Salud; Vitales la muestra como «ingresado a mano». */
export const USER_ENTERED_DEVICE = "apple-user-entered";

const HOUR_MS = 3_600_000;
const MAX_PAGES = 40;

export type AppleVitalItem = {
  metric: AppleVitalType;
  value: VitalValue;
  at: number;
  /** UUID de la muestra de Salud; los totales diarios usan el ID determinista de Vitales. */
  id?: string;
  device?: string;
};

export interface AppleVitalsDeps {
  read(type: AppleVitalType, anchor?: string): Promise<AnchoredPage>;
  commit(type: AppleVitalType, anchor: string): Promise<void>;
  /** Total por día local: pasos del día u horas de la noche que termina ese día. */
  totals(type: "steps" | "sleep", dates: string[], now: Date): Promise<Map<string, number>>;
  send(item: AppleVitalItem): Promise<void>;
  /** Se vuelve a consultar entre envíos: la sesión o el consentimiento pueden cambiar a mitad. */
  allowed(): boolean;
  ignoredBundles?: ReadonlySet<string>;
  trace?(event: "conflict" | "failed", detail: { type: AppleVitalType; status?: number }): void;
  now?(): Date;
}

export interface AppleVitalsResult {
  sent: number;
  conflicts: number;
  failed: AppleVitalType[];
  stopped: boolean;
}

/** Reglas 3 y 4 de DISENO §4: descarta lo escrito por esta app y por la app del reloj vinculado. */
export function keepSample(sample: AnchoredSample, ignored: ReadonlySet<string> = new Set()) {
  if (sample.bundle === OWN_BUNDLE || (sample.bundle && ignored.has(sample.bundle))) return false;
  return [sample.value, sample.start, sample.end].every(Number.isFinite);
}

/** Frecuencia cardíaca: la muestra más reciente de cada hora (como máximo 24 por día). */
export function latestPerHour(samples: readonly AnchoredSample[]) {
  const hours = new Map<number, AnchoredSample>();
  for (const sample of samples) {
    const hour = Math.floor(sample.start / HOUR_MS);
    const current = hours.get(hour);
    if (!current || sample.start > current.start || (sample.start === current.start && sample.id > current.id))
      hours.set(hour, sample);
  }
  return [...hours.values()].sort((a, b) => a.start - b.start);
}

function deviceOf(sample: AnchoredSample) {
  return sample.userEntered ? USER_ENTERED_DEVICE : sample.device?.slice(0, 120) || undefined;
}

/** Muestras puntuales (todo menos pasos y sueño) listas para enviar, con el UUID de Salud como ID. */
export function pointItems(
  type: Exclude<AppleVitalType, "steps" | "sleep">, samples: readonly AnchoredSample[], ignored?: ReadonlySet<string>,
): AppleVitalItem[] {
  const kept = samples.filter(sample => keepSample(sample, ignored));
  const chosen = type === "heartRate" ? latestPerHour(kept) : kept;
  return chosen.flatMap((sample): AppleVitalItem[] => {
    if (type === "bloodPressure") {
      if (sample.diastolic === undefined || !Number.isFinite(sample.diastolic)) return [];
      return [{ metric: type, id: sample.id, at: sample.start, device: deviceOf(sample),
        value: { systolic: Math.round(sample.value), diastolic: Math.round(sample.diastolic) } }];
    }
    const value = type === "oxygen" || type === "heartRate" || type === "glucose"
      ? Math.round(sample.value * 10) / 10 : Math.round(sample.value * 100) / 100;
    return [{ metric: type, id: sample.id, at: sample.start, device: deviceOf(sample), value }];
  });
}

/**
 * Días locales que una página cambió. Los pasos cuentan por el día en que empiezan; el sueño, por el
 * día en que la persona despierta. Cualquier muestra de sueño (también «en cama») recalcula la noche.
 */
export function changedDays(type: "steps" | "sleep", samples: readonly AnchoredSample[], ignored?: ReadonlySet<string>) {
  const dates = new Set<string>();
  for (const sample of samples) {
    if (!keepSample(sample, ignored)) continue;
    dates.add(toLocalISODate(new Date(type === "sleep" ? sample.end : sample.start)));
  }
  return [...dates].sort();
}

export function dayBounds(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { start: new Date(year, month - 1, day).getTime(), end: new Date(year, month - 1, day + 1).getTime() };
}

/**
 * Hora del total diario. Para días pasados es el punto medio del día, igual que la lectura de 7 días
 * anterior, así el mismo total conserva su ID y no se repite. Hoy es la hora de la lectura: el total
 * más nuevo queda como «actual».
 */
export function totalTimestamp(date: string, now: Date) {
  if (date === toLocalISODate(now)) return now.getTime();
  const { start, end } = dayBounds(date);
  return start + Math.floor((end - start) / 2);
}

function statusOf(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

export async function syncAppleVitals(
  deps: AppleVitalsDeps, types: readonly AppleVitalType[] = APPLE_VITAL_TYPES,
): Promise<AppleVitalsResult> {
  const result: AppleVitalsResult = { sent: 0, conflicts: 0, failed: [], stopped: false };
  const ignored = deps.ignoredBundles ?? new Set<string>();
  for (const type of types) {
    let anchor: string | undefined;
    try {
      for (let page = 0; page < MAX_PAGES; page++) {
        if (!deps.allowed()) { result.stopped = true; return result; }
        const { samples, anchor: next, more } = await deps.read(type, anchor);
        let items: AppleVitalItem[];
        if (type === "steps" || type === "sleep") {
          const now = deps.now?.() ?? new Date();
          const dates = changedDays(type, samples, ignored);
          const totals = dates.length ? await deps.totals(type, dates, now) : new Map<string, number>();
          items = [...totals].map(([date, value]) => ({ metric: type, value, at: totalTimestamp(date, now) }));
        } else {
          items = pointItems(type, samples, ignored);
        }
        for (const item of items) {
          if (!deps.allowed()) { result.stopped = true; return result; }
          try {
            await deps.send(item);
            result.sent++;
          } catch (error) {
            // Mismo ID con otros datos: el servidor ya tiene una versión. No se reintenta.
            if (statusOf(error) !== 409) throw error;
            result.conflicts++;
            deps.trace?.("conflict", { type, status: 409 });
          }
        }
        if (!deps.allowed()) { result.stopped = true; return result; }
        if (next) {
          await deps.commit(type, next);
          anchor = next;
        }
        if (!more || !next) break;
      }
    } catch (error) {
      result.failed.push(type);
      deps.trace?.("failed", { type, status: statusOf(error) });
    }
  }
  return result;
}
