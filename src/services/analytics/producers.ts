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

/**
 * Dueño de la operación (ver `analyticsOwner()`): los productores llamados
 * tras un `await` lo reciben capturado ANTES de esperar, para no atribuir a
 * la sesión nueva un hecho de la cuenta anterior.
 */
export interface ProducerOptions {
  owner?: string | null;
}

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
export function trackProtocolStep(
  localDate: string,
  step: string,
  { owner }: ProducerOptions = {},
): void {
  if (step === "chest") {
    track({ name: "cofre_abierto" }, { onceKey: `cofre:${localDate}`, owner });
    return;
  }
  const paso = PROTOCOL_STEP_TO_PASO[step];
  if (paso)
    track(
      { name: "paso_completado", properties: { paso } },
      { onceKey: `paso:${localDate}:${paso}`, owner },
    );
}

/** Cierre del día confirmado por el servidor. */
export function trackProtocolCompleted(
  localDate: string,
  { owner }: ProducerOptions = {},
): void {
  track(
    { name: "protocolo_completado" },
    { onceKey: `protocolo:${localDate}`, owner },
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
      track(
        { name: "nivel_subido" },
        { onceKey: `nivel:${snapshot.level}`, owner: account },
      );
    }
    if (previous.streak > 0 && snapshot.streak === 0) {
      track(
        { name: "racha_perdida" },
        { onceKey: `racha:${snapshot.today.localDate}`, owner: account },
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
export function trackVitalRecorded(
  metric: string,
  source: string,
  { owner }: ProducerOptions = {},
): void {
  const tipo = VITAL_TO_TIPO[metric];
  const origen = VITAL_SOURCE_TO_ORIGEN[source];
  if (tipo && origen)
    track(
      { name: "medicion_registrada", properties: { tipo, origen } },
      { owner },
    );
}

/** Peso registrado a mano (modal del avatar). */
export function trackManualWeight({ owner }: ProducerOptions = {}): void {
  track(
    {
      name: "medicion_registrada",
      properties: { tipo: "weight", origen: "manual" },
    },
    { owner },
  );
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
  { owner }: ProducerOptions = {},
): void {
  const origen: Origen =
    source === "apple-health" ? "apple_health" : "health_connect";
  for (const tipo of types) {
    track(
      { name: "medicion_registrada", properties: { tipo, origen } },
      {
        onceKey: `salud:${origen}:${tipo}:${localDate}`,
        owner,
      },
    );
  }
}

/** Métricas diarias del anillo/banda subidas por BLE (pasos y sueño). */
export function trackBleDayRecorded(
  localDate: string,
  types: readonly ("steps" | "sleep")[],
  { owner }: ProducerOptions = {},
): void {
  for (const tipo of types) {
    track(
      { name: "medicion_registrada", properties: { tipo, origen: "ble" } },
      {
        onceKey: `ble:${tipo}:${localDate}`,
        owner,
      },
    );
  }
}

/** Resultado de una sincronización de Apple Health (como máximo uno por hora y resultado). */
export function trackAppleSync(
  ok: boolean,
  now = new Date(),
  { owner }: ProducerOptions = {},
): void {
  const hour = now.toISOString().slice(0, 13);
  track(
    { name: ok ? "sync_apple_ok" : "sync_apple_error" },
    { onceKey: `sync:${ok ? "ok" : "error"}:${hour}`, now, owner },
  );
}

// ---------------------------------------------------------------------------
// Plan del recorrido de pago
// ---------------------------------------------------------------------------

const JOURNEY_KEY = "copp_analytics_journey_v1";
/** Generaciones recordadas por cuenta (las más recientes). */
const MAX_JOURNEY_GENERATIONS = 20;

function readJourney(): Record<string, string[]> {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(JOURNEY_KEY) ?? "{}",
    );
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string[]>)
      : {};
  } catch {
    return {};
  }
}

function writeJourney(value: Record<string, string[]>): void {
  try {
    localStorage.setItem(JOURNEY_KEY, JSON.stringify(value));
  } catch {
    // Sin almacenamiento solo se pierde la reconciliación tras reabrir.
  }
}

/**
 * Observa la generación del plan de pago de `account`. Recuerda (por cuenta y
 * en almacenamiento, no en el componente) las generaciones vistas en
 * `pending`/`running`; cuando una de ellas aparece en `ready`, aunque sea en
 * otra apertura de la app, emite `plan_generado` una vez por generación.
 * Una generación que solo se ve ya lista (plan antiguo) no se cuenta.
 */
export function observeJourneyGeneration(
  account: string,
  generation: { generationId: string; status: string },
): void {
  if (!account || !generation.generationId) return;
  const all = readJourney();
  const known = Array.isArray(all[account]) ? all[account] : [];
  const { generationId, status } = generation;
  if (status === "pending" || status === "running") {
    if (known.includes(generationId)) return;
    all[account] = [...known, generationId].slice(-MAX_JOURNEY_GENERATIONS);
    writeJourney(all);
    return;
  }
  if (!known.includes(generationId)) return;
  if (status === "ready")
    track(
      { name: "plan_generado" },
      { onceKey: `journey:${generationId}`, owner: account },
    );
  // Lista o fallida: el trabajo terminó (un reintento vuelve a `pending`).
  const rest = known.filter((id) => id !== generationId);
  if (rest.length) all[account] = rest;
  else delete all[account];
  writeJourney(all);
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
export function trackAiConsult(
  modulo: ModuloIa,
  { owner }: ProducerOptions = {},
): void {
  track({ name: "ia_consulta", properties: { modulo } }, { owner });
}
