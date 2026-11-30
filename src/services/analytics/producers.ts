/**
 * Productores de eventos de analítica (KAN-177): traducen hechos del
 * producto al vocabulario cerrado del contrato y fijan la `onceKey` que
 * garantiza "llega una vez" por hecho. Los puntos de la UI llaman a estas
 * funciones en lugar de construir eventos a mano.
 *
 * Nada de aquí lee ni envía valores de salud: solo QUÉ ocurrió (tipo de
 * medición, paso, módulo), nunca el valor medido ni texto del usuario.
 */

import { track } from "./analytics-service";
import type { ModuloIa, Origen, Paso, TipoMedicion } from "./contract";

// ---------------------------------------------------------------------------
// Protocolo diario, cofre, cierre, nivel y racha
// ---------------------------------------------------------------------------

/** Paso del protocolo de la app → dimensión `paso` del contrato. */
const PROTOCOL_STEP_TO_PASO: Record<string, Paso> = {
  exercise: "exercise",
  diet: "nutrition",
  vitals: "vitals",
  emotional: "mindfulness",
};

/**
 * Paso del protocolo confirmado por el servidor (`receipt.created`). El cofre
 * (`chest`) es `cofre_abierto`; los pasos 1–4 son `paso_completado`.
 */
export function trackProtocolStep(localDate: string, step: string): void {
  if (step === "chest") {
    track({ name: "cofre_abierto" }, { onceKey: `cofre:${localDate}` });
    return;
  }
  const paso = PROTOCOL_STEP_TO_PASO[step];
  if (paso)
    track(
      { name: "paso_completado", properties: { paso } },
      { onceKey: `paso:${localDate}:${paso}` },
    );
}

/** Cierre del día confirmado por el servidor. */
export function trackProtocolCompleted(localDate: string): void {
  track(
    { name: "protocolo_completado" },
    { onceKey: `protocolo:${localDate}` },
  );
}

const PROGRESS_KEY = "copp_analytics_progress_v1";

interface ProgressMark {
  level: number;
  streak: number;
}

function readProgress(): Record<string, ProgressMark> {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(PROGRESS_KEY) ?? "{}",
    );
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, ProgressMark>)
      : {};
  } catch {
    return {};
  }
}

function writeProgress(value: Record<string, ProgressMark>): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(value));
  } catch {
    // Sin almacenamiento no hay línea base: no se emiten transiciones.
  }
}

/**
 * Observa el saldo de recompensas del servidor y emite las transiciones:
 * - `nivel_subido` cuando el nivel supera al último observado.
 * - `racha_perdida` cuando la racha pasa de >0 a 0 (el backend solo la pone
 *   en 0 si falta el cierre de ayer; hoy sin cerrar no la rompe).
 * La primera observación de una cuenta solo fija la línea base.
 */
export function observeProtocolProgress(
  account: string,
  snapshot: { level: number; streak: number; today: { localDate: string } },
): void {
  if (
    !account ||
    !Number.isInteger(snapshot.level) ||
    !Number.isInteger(snapshot.streak)
  )
    return;
  const all = readProgress();
  const previous = all[account];
  if (previous) {
    if (snapshot.level > previous.level) {
      track({ name: "nivel_subido" }, { onceKey: `nivel:${snapshot.level}` });
    }
    if (previous.streak > 0 && snapshot.streak === 0) {
      track(
        { name: "racha_perdida" },
        { onceKey: `racha:${snapshot.today.localDate}` },
      );
    }
  }
  // El nivel nunca retrocede en la línea base (evita re-emitir tras un ajuste).
  all[account] = {
    level: Math.max(previous?.level ?? 0, snapshot.level),
    streak: snapshot.streak,
  };
  writeProgress(all);
}

// ---------------------------------------------------------------------------
// Mediciones
// ---------------------------------------------------------------------------

/** Métrica del módulo de signos vitales → `tipo`. */
const VITAL_TO_TIPO: Record<string, TipoMedicion> = {
  heartRate: "heart_rate",
  bloodPressure: "blood_pressure",
  oxygen: "spo2",
  steps: "steps",
  sleep: "sleep",
  weight: "weight",
  temperature: "temperature",
  glucose: "glucose",
};

/** Origen del módulo de signos vitales → `origen`. */
const VITAL_SOURCE_TO_ORIGEN: Record<string, Origen> = {
  manual: "manual",
  apple: "apple_health",
  watch: "ble",
};

/** Medición guardada desde Signos vitales (sin valor: solo tipo y origen). */
export function trackVitalRecorded(metric: string, source: string): void {
  const tipo = VITAL_TO_TIPO[metric];
  const origen = VITAL_SOURCE_TO_ORIGEN[source];
  if (tipo && origen)
    track({ name: "medicion_registrada", properties: { tipo, origen } });
}

/** Peso registrado a mano (modal del avatar). */
export function trackManualWeight(): void {
  track({
    name: "medicion_registrada",
    properties: { tipo: "weight", origen: "manual" },
  });
}

/**
 * Día de Apple Health / Health Connect persistido en el servidor. Se emite
 * una vez por día y tipo; `fingerprint` (huella local, no viaja) solo evita
 * contar dos veces el mismo dato al re-sincronizar.
 */
export function trackHealthDayRecorded(
  source: "apple-health" | "health-connect",
  localDate: string,
  types: readonly ("steps" | "sleep")[],
): void {
  const origen: Origen =
    source === "apple-health" ? "apple_health" : "health_connect";
  for (const tipo of types) {
    track(
      { name: "medicion_registrada", properties: { tipo, origen } },
      {
        onceKey: `salud:${origen}:${tipo}:${localDate}`,
      },
    );
  }
}

/** Métricas diarias del anillo/banda subidas por BLE (pasos y sueño). */
export function trackBleDayRecorded(
  localDate: string,
  types: readonly ("steps" | "sleep")[],
): void {
  for (const tipo of types) {
    track(
      { name: "medicion_registrada", properties: { tipo, origen: "ble" } },
      {
        onceKey: `ble:${tipo}:${localDate}`,
      },
    );
  }
}

/** Resultado de una sincronización de Apple Health (como máximo uno por hora y resultado). */
export function trackAppleSync(ok: boolean, now = new Date()): void {
  const hour = now.toISOString().slice(0, 13);
  track(
    { name: ok ? "sync_apple_ok" : "sync_apple_error" },
    { onceKey: `sync:${ok ? "ok" : "error"}:${hour}`, now },
  );
}

// ---------------------------------------------------------------------------
// IA (Vita y chat)
// ---------------------------------------------------------------------------

/** Módulo de origen de Vita → `modulo` del contrato. */
const VITA_MODULE_TO_MODULO: Record<string, ModuloIa> = {
  diet: "nutrition",
  exercise: "exercise",
  vitals: "vitals",
};

export function vitaModulo(module: string | undefined): ModuloIa {
  return (module && VITA_MODULE_TO_MODULO[module]) || "wellness";
}

/** Consulta a la IA respondida (sin texto: solo el módulo). */
export function trackAiConsult(modulo: ModuloIa): void {
  track({ name: "ia_consulta", properties: { modulo } });
}
