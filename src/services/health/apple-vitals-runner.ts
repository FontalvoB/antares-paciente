import { loadSavedDevice } from "../../devices/device-store";
import { syncAppleVital } from "../../features/wellness/vitals/vitals-devices";
import { dayBounds, OWN_BUNDLE, syncAppleVitals } from "./apple-vitals-sync";
import type { AppleVitalsResult, AppleVitalType } from "./apple-vitals-sync";
import { native, readHealthMetric, summarizeHealthData } from "./health-service";

const SLEEP_LOOKBACK_MS = 18 * 3_600_000;

/**
 * DISENO §4.4: apps del fabricante del reloj BLE que también escriben en Salud. Con un reloj vinculado,
 * lo que esas apps escriben ya llega a Vitales como «Reloj» y aquí se descarta. Lista configurable
 * (`VITE_HEALTH_WATCH_BUNDLES`, separada por comas); se completa en la fase 4 con AWA-151.
 */
export function watchVendorBundles(): string[] {
  return String(import.meta.env.VITE_HEALTH_WATCH_BUNDLES ?? "")
    .split(",").map(bundle => bundle.trim()).filter(Boolean);
}

export function ignoredBundles(userId: string): Set<string> {
  const ignored = new Set([OWN_BUNDLE]);
  if (loadSavedDevice(userId)) for (const bundle of watchVendorBundles()) ignored.add(bundle);
  return ignored;
}

async function dailyTotals(type: "steps" | "sleep", dates: string[], now: Date) {
  const totals = new Map<string, number>();
  if (type === "steps") {
    for (const date of dates) {
      const { start, end } = dayBounds(date);
      const until = Math.min(end, now.getTime());
      if (until <= start) continue;
      // Una sola estadística por día: Salud ya quita el doble conteo de iPhone y Apple Watch.
      const [total] = await readHealthMetric("steps", start, until);
      if (total) totals.set(date, Math.round(total.value));
    }
    return totals;
  }
  const from = dayBounds(dates[0]).start;
  const to = Math.min(dayBounds(dates[dates.length - 1]).end, now.getTime());
  if (to <= from) return totals;
  const samples = await readHealthMetric("sleep", from - SLEEP_LOOKBACK_MS, to);
  const wanted = new Set(dates);
  for (const day of summarizeHealthData(samples, new Date(from), new Date(to))) {
    const minutes = day.values.sleep;
    if (wanted.has(day.date) && minutes) totals.set(day.date, Math.round(minutes / 6) / 10);
  }
  return totals;
}

/** Corre la sincronización de Apple Salud → Vitales para la cuenta, contra el plugin nativo. */
export function runAppleVitalsSync(
  userId: string, signal: AbortSignal, allowed: () => boolean, types?: readonly AppleVitalType[],
): Promise<AppleVitalsResult> {
  return syncAppleVitals({
    read: (type, anchor) => native.readChanges({ userId, type, ...(anchor ? { anchor } : {}) }),
    commit: (type, anchor) => native.commitAnchor({ userId, type, anchor }),
    totals: dailyTotals,
    send: async item => { await syncAppleVital(userId, item, signal); },
    allowed: () => !signal.aborted && allowed(),
    ignoredBundles: ignoredBundles(userId),
    // Traza sin valores ni IDs: solo el tipo y el estado HTTP.
    trace: (event, detail) => console.warn(`[apple-health] ${event}`, detail.type, detail.status ?? ""),
  }, types);
}

export function resetAppleAnchors(userId: string) {
  return native.resetAnchors({ userId });
}
