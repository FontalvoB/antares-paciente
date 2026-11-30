/**
 * Cliente de analítica del piloto v5.1 (KAN-177) con cola offline.
 *
 * Flujo: los puntos del producto llaman `track()` (síncrono, nunca lanza,
 * nunca bloquea la UI). El evento recibe su UUID v4 y su `occurredAt` en el
 * momento de la captura y se guarda en `localStorage`; un despacho diferido
 * envía lotes al backend y los retira al recibir `204`.
 *
 * Reglas (docs/modules/pilot-analytics/README.md del backend):
 * - Cola por cuenta: cada evento queda ligado al usuario del JWT vigente al
 *   capturarlo y solo se envía con la sesión de esa misma cuenta
 *   (`expectedUserId`). Nunca se transfieren eventos entre cuentas.
 * - Antes de autenticarse solo se admite `registro_iniciado`; queda en un
 *   cubo anónimo que `claimAnonymousEvents()` liga a la primera sesión del
 *   mismo flujo (activación por OTP). Cualquier otro login lo descarta.
 * - Lotes de ≤50 eventos y ≤32 KiB; un lote por ciclo con ≥6,5 s entre
 *   envíos (el servidor admite 10 lotes/min por usuario).
 * - Dedupe por `eventId`: un reintento reenvía los mismos UUID y timestamp
 *   (el servidor deduplica), y un mismo UUID nunca se encola dos veces.
 *   `onceKey` evita además capturar dos veces el mismo hecho de producto.
 * - Red/timeout/401/429/5xx → se conserva el lote, backoff exponencial con
 *   jitter (429 espera ≥60 s). 400/413 → se parte el lote a la mitad
 *   conservando UUID y timestamp; un evento aislado que sigue fallando se
 *   descarta. 403/415/otros 4xx → se descarta el lote (no es reintentable).
 * - Crecimiento acotado: 500 eventos por cuenta (desaloja el más viejo) y
 *   TTL de 7 días (24 h para el cubo anónimo).
 *
 * `VITE_ANALYTICS_ENABLED=false` apaga la captura y el envío (por defecto
 * activo en todos los modos, incluido producción).
 */

import { ApiError, apiFetch } from "../../utils/apiClient";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import {
  ANALYTICS_BATCH_ENDPOINT,
  MAX_BATCH_BYTES,
  MAX_EVENTS_PER_BATCH,
  batchBytes,
  newEventId,
  normalizeProperties,
  toWireEvent,
} from "./contract";
import type {
  AnalyticsEventInput,
  AnalyticsEventName,
  WireBatch,
  WireEvent,
} from "./contract";

export const ANALYTICS_ENABLED =
  import.meta.env.VITE_ANALYTICS_ENABLED !== "false";

export const ANALYTICS_STORAGE_KEY = "copp_analytics_queue_v1";
export const ANALYTICS_MAX_EVENTS_PER_ACCOUNT = 500;
export const ANALYTICS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ANALYTICS_ANON_TTL_MS = 24 * 60 * 60 * 1000;
/** Ventana de memoria de `onceKey`. */
export const ANALYTICS_ONCE_TTL_MS = 35 * 24 * 60 * 60 * 1000;
const MAX_ONCE_KEYS = 1000;
/** Espera de agrupación tras capturar (agrupa ráfagas en un lote). */
export const ANALYTICS_DEBOUNCE_MS = 4_000;
/** Separación mínima entre lotes (10/min en el servidor → ≥6 s). */
export const ANALYTICS_MIN_SEND_INTERVAL_MS = 6_500;
export const ANALYTICS_BACKOFF_CAP_MS = 5 * 60_000;
export const ANALYTICS_RATE_LIMIT_WAIT_MS = 60_000;

/** Cubo de eventos capturados sin sesión (solo `registro_iniciado`). */
const ANON = "anon";
const PRE_AUTH_EVENTS: ReadonlySet<AnalyticsEventName> = new Set([
  "registro_iniciado",
]);

interface QueuedEvent {
  eventId: string;
  name: AnalyticsEventName;
  occurredAt: string;
  properties?: Record<string, string>;
  /** Momento de encolado (ms) para el TTL local; no viaja. */
  queuedAt: number;
}

interface AnalyticsState {
  v: 1;
  buckets: Record<string, QueuedEvent[]>;
  once: Record<string, number>;
}

export interface TrackOptions {
  /**
   * Clave local del hecho de producto (p. ej. `protocolo:2026-11-30`). Si ya
   * se capturó para la misma cuenta dentro de la ventana, no se repite.
   */
  onceKey?: string;
  now?: Date;
}

export type FlushOutcome =
  | "disabled"
  | "busy"
  | "no-session"
  | "offline"
  | "empty"
  | "waiting"
  | "sent"
  | "retry"
  | "split"
  | "dropped"
  | "session-changed";

// ---------------------------------------------------------------------------
// Persistencia
// ---------------------------------------------------------------------------

let memoryState: AnalyticsState | null = null;

function emptyState(): AnalyticsState {
  return { v: 1, buckets: {}, once: {} };
}

function readState(): AnalyticsState {
  try {
    const raw = localStorage.getItem(ANALYTICS_STORAGE_KEY);
    if (!raw) return memoryState ?? emptyState();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed as AnalyticsState).v !== 1
    )
      return emptyState();
    const state = parsed as AnalyticsState;
    return {
      v: 1,
      buckets:
        state.buckets && typeof state.buckets === "object" ? state.buckets : {},
      once: state.once && typeof state.once === "object" ? state.once : {},
    };
  } catch {
    // Almacén bloqueado o corrupto: la cola vive en memoria esta sesión.
    return memoryState ?? emptyState();
  }
}

function writeState(state: AnalyticsState): void {
  memoryState = state;
  try {
    localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Almacén lleno o bloqueado: se conserva en memoria.
  }
}

/** Purga eventos vencidos/invalidos y `onceKey` caducadas. */
function prune(state: AnalyticsState, now: number): AnalyticsState {
  const buckets: Record<string, QueuedEvent[]> = {};
  for (const [owner, events] of Object.entries(state.buckets)) {
    if (!Array.isArray(events)) continue;
    const ttl = owner === ANON ? ANALYTICS_ANON_TTL_MS : ANALYTICS_TTL_MS;
    const fresh = events.filter(
      (event) =>
        event &&
        typeof event.queuedAt === "number" &&
        now - event.queuedAt <= ttl &&
        toWireEvent(event, now) !== null,
    );
    if (fresh.length) buckets[owner] = fresh;
  }
  const entries = Object.entries(state.once)
    .filter(
      ([, at]) => typeof at === "number" && now - at <= ANALYTICS_ONCE_TTL_MS,
    )
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_ONCE_KEYS);
  return { v: 1, buckets, once: Object.fromEntries(entries) };
}

/** Cuenta del JWT vigente. Nunca lanza: la analítica no puede romper un flujo. */
function currentUserId(): string | null {
  try {
    return sessionUserId(getAccessToken());
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Captura
// ---------------------------------------------------------------------------

/**
 * Captura un evento. Devuelve `true` si quedó encolado. Nunca lanza: la
 * analítica jamás interrumpe un flujo del paciente.
 */
export function track(
  input: AnalyticsEventInput,
  options: TrackOptions = {},
): boolean {
  if (!ANALYTICS_ENABLED) return false;
  try {
    const properties = normalizeProperties(
      input.name,
      "properties" in input ? input.properties : undefined,
    );
    if (properties === null) {
      console.warn(
        `[analytics] Evento fuera de contrato descartado: ${String(input.name)}`,
      );
      return false;
    }
    const userId = currentUserId();
    const owner = userId ?? (PRE_AUTH_EVENTS.has(input.name) ? ANON : null);
    // Sin sesión (modo demo) no hay a quién atribuir el evento.
    if (!owner) return false;

    const now = options.now ?? new Date();
    const state = prune(readState(), now.getTime());
    if (options.onceKey) {
      const key = `${owner}|${options.onceKey}`;
      if (state.once[key] !== undefined) return false;
      state.once[key] = now.getTime();
    }
    const event: QueuedEvent = {
      eventId: newEventId(),
      name: input.name,
      occurredAt: now.toISOString(),
      queuedAt: now.getTime(),
      ...(properties ? { properties } : {}),
    };
    const bucket = state.buckets[owner] ?? [];
    if (!bucket.some((queued) => queued.eventId === event.eventId))
      bucket.push(event);
    // Crecimiento acotado: desaloja lo más viejo.
    state.buckets[owner] = bucket.slice(-ANALYTICS_MAX_EVENTS_PER_ACCOUNT);
    writeState(state);
    scheduleFlush(ANALYTICS_DEBOUNCE_MS);
    return true;
  } catch {
    return false;
  }
}

/**
 * Liga los eventos anónimos (inicio de registro) a la cuenta recién
 * activada en el MISMO flujo. Llamar justo después de la verificación OTP.
 */
export function claimAnonymousEvents(): void {
  if (!ANALYTICS_ENABLED) return;
  const userId = currentUserId();
  if (!userId) return;
  const state = prune(readState(), Date.now());
  const anon = state.buckets[ANON];
  if (!anon?.length) return;
  const target = state.buckets[userId] ?? [];
  const known = new Set(target.map((event) => event.eventId));
  state.buckets[userId] = [
    ...target,
    ...anon.filter((event) => !known.has(event.eventId)),
  ].slice(-ANALYTICS_MAX_EVENTS_PER_ACCOUNT);
  delete state.buckets[ANON];
  writeState(state);
  scheduleFlush(ANALYTICS_DEBOUNCE_MS);
}

// ---------------------------------------------------------------------------
// Lotes
// ---------------------------------------------------------------------------

/**
 * Toma, en orden FIFO, el mayor prefijo de eventos válidos que cabe en
 * `limit` eventos y en el tope de bytes. Exportado puro para tests.
 */
export function buildBatch(
  events: readonly {
    eventId: string;
    name: string;
    occurredAt: string;
    properties?: unknown;
  }[],
  limit: number = MAX_EVENTS_PER_BATCH,
  now: number = Date.now(),
): { batch: WireBatch; invalid: string[] } {
  const wire: WireEvent[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const event of events) {
    if (wire.length >= Math.min(limit, MAX_EVENTS_PER_BATCH)) break;
    const candidate = toWireEvent(event, now);
    if (!candidate) {
      invalid.push(event.eventId);
      continue;
    }
    if (seen.has(candidate.eventId)) continue;
    if (batchBytes({ events: [...wire, candidate] }) > MAX_BATCH_BYTES) {
      if (wire.length === 0) invalid.push(event.eventId);
      break;
    }
    seen.add(candidate.eventId);
    wire.push(candidate);
  }
  return { batch: { events: wire }, invalid };
}

// ---------------------------------------------------------------------------
// Despacho
// ---------------------------------------------------------------------------

let inFlight: Promise<FlushOutcome> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let timerAt = 0;
let attempts = 0;
let nextAllowedAt = 0;
let batchLimit = MAX_EVENTS_PER_BATCH;
let autoFlushStarted = false;

/** Backoff exponencial con jitter: `min(2s · 2^n, 5 min)` + hasta 1 s. */
export function computeAnalyticsBackoffMs(
  retryCount: number,
  random: () => number = Math.random,
): number {
  const safe = Number.isFinite(retryCount) && retryCount > 0 ? retryCount : 0;
  return (
    Math.min(2_000 * 2 ** safe, ANALYTICS_BACKOFF_CAP_MS) + random() * 1_000
  );
}

function scheduleFlush(delayMs: number): void {
  if (!ANALYTICS_ENABLED || typeof setTimeout === "undefined") return;
  const at = Math.max(Date.now() + delayMs, nextAllowedAt);
  // Conserva un temporizador más próximo si ya existe.
  if (timer && timerAt <= at) return;
  if (timer) clearTimeout(timer);
  timerAt = at;
  timer = setTimeout(
    () => {
      timer = null;
      timerAt = 0;
      void flushAnalytics();
    },
    Math.max(0, at - Date.now()),
  );
}

function isOnline(): boolean {
  return (
    typeof navigator === "undefined" ||
    typeof navigator.onLine !== "boolean" ||
    navigator.onLine
  );
}

function removeEvents(owner: string, ids: ReadonlySet<string>): void {
  // Relee: pudo encolarse algo nuevo mientras el lote viajaba.
  const state = readState();
  const bucket = state.buckets[owner];
  if (!bucket) return;
  const rest = bucket.filter((event) => !ids.has(event.eventId));
  if (rest.length) state.buckets[owner] = rest;
  else delete state.buckets[owner];
  writeState(state);
}

/**
 * Envía UN lote de la cuenta activa. Programa el siguiente si queda cola.
 * Seguro de llamar en cualquier momento (single-flight).
 */
export function flushAnalytics(): Promise<FlushOutcome> {
  if (!ANALYTICS_ENABLED) return Promise.resolve("disabled");
  if (inFlight) return Promise.resolve("busy");
  // Un fallo inesperado deja la cola intacta para el siguiente ciclo y nunca
  // se convierte en una promesa rechazada sin manejar.
  inFlight = runFlush()
    .catch((): FlushOutcome => "retry")
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function runFlush(): Promise<FlushOutcome> {
  const now = Date.now();
  const userId = currentUserId();
  if (!userId) return "no-session";

  let state = prune(readState(), now);
  // Un login que no vino del flujo de activación no reclama el inicio anónimo.
  if (state.buckets[ANON]) delete state.buckets[ANON];
  writeState(state);

  const queue = state.buckets[userId] ?? [];
  if (!queue.length) return "empty";
  if (!isOnline()) return "offline";
  if (now < nextAllowedAt) {
    scheduleFlush(nextAllowedAt - now);
    return "waiting";
  }

  const { batch, invalid } = buildBatch(queue, batchLimit, now);
  if (invalid.length) removeEvents(userId, new Set(invalid));
  if (!batch.events.length) {
    state = readState();
    if (state.buckets[userId]?.length) scheduleFlush(0);
    return "dropped";
  }
  const ids = new Set(batch.events.map((event) => event.eventId));

  try {
    await apiFetch<void>(ANALYTICS_BATCH_ENDPOINT, {
      method: "POST",
      body: batch,
      expectedUserId: userId,
      timeoutMs: 15_000,
    });
    removeEvents(userId, ids);
    attempts = 0;
    batchLimit = Math.min(MAX_EVENTS_PER_BATCH, batchLimit * 2);
    nextAllowedAt = Date.now() + ANALYTICS_MIN_SEND_INTERVAL_MS;
    if (readState().buckets[userId]?.length)
      scheduleFlush(ANALYTICS_MIN_SEND_INTERVAL_MS);
    return "sent";
  } catch (error) {
    return handleFailure(error, userId, batch, ids);
  }
}

function handleFailure(
  error: unknown,
  userId: string,
  batch: WireBatch,
  ids: ReadonlySet<string>,
): FlushOutcome {
  if (error instanceof ApiError && error.code === "SESSION_CHANGED") {
    // Otra cuenta tomó la sesión: su cola se envía en su propio ciclo.
    scheduleFlush(0);
    return "session-changed";
  }
  const status = error instanceof ApiError ? error.status : 0;
  const transport =
    !(error instanceof ApiError) ||
    error.errorType === "network" ||
    error.errorType === "TIMEOUT" ||
    status === 0 ||
    status === 401 ||
    status === 408 ||
    status === 429 ||
    status >= 500;

  if (transport) {
    attempts += 1;
    const wait = Math.max(
      computeAnalyticsBackoffMs(attempts),
      status === 429 ? ANALYTICS_RATE_LIMIT_WAIT_MS : 0,
    );
    nextAllowedAt = Date.now() + wait;
    scheduleFlush(wait);
    return "retry";
  }

  if ((status === 400 || status === 413) && batch.events.length > 1) {
    // Aísla el evento rechazado: mitades con los mismos UUID y timestamp.
    batchLimit = Math.max(1, Math.ceil(batch.events.length / 2));
    nextAllowedAt = Date.now() + ANALYTICS_MIN_SEND_INTERVAL_MS;
    scheduleFlush(ANALYTICS_MIN_SEND_INTERVAL_MS);
    return "split";
  }

  // Evento aislado inválido (p. ej. reloj adelantado >5 min) o 403/415:
  // no es reintentable; se descarta para no bloquear la cola.
  console.warn(
    `[analytics] Lote descartado (HTTP ${status}, ${batch.events.length} eventos).`,
  );
  removeEvents(userId, ids);
  nextAllowedAt = Date.now() + ANALYTICS_MIN_SEND_INTERVAL_MS;
  if (readState().buckets[userId]?.length)
    scheduleFlush(ANALYTICS_MIN_SEND_INTERVAL_MS);
  return "dropped";
}

/**
 * Arranca el despacho automático: al iniciar, al recuperar red, al volver a
 * primer plano y al pasar a segundo plano. Idempotente.
 */
export function startAnalytics(): void {
  if (!ANALYTICS_ENABLED || autoFlushStarted || typeof window === "undefined")
    return;
  autoFlushStarted = true;
  const kick = () => scheduleFlush(0);
  window.addEventListener("online", kick);
  window.addEventListener("focus", kick);
  document.addEventListener("visibilitychange", kick);
  scheduleFlush(ANALYTICS_DEBOUNCE_MS);
}

/** Eventos pendientes de la cuenta activa (diagnóstico/tests). */
export function pendingAnalyticsCount(): number {
  const userId = currentUserId();
  if (!userId) return 0;
  return prune(readState(), Date.now()).buckets[userId]?.length ?? 0;
}

/** Solo tests: reinicia estado en memoria y temporizadores. */
export function __resetAnalyticsForTests(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  timerAt = 0;
  inFlight = null;
  attempts = 0;
  nextAllowedAt = 0;
  batchLimit = MAX_EVENTS_PER_BATCH;
  memoryState = null;
  autoFlushStarted = false;
}

/** Solo tests: estado persistido. */
export function __readAnalyticsStateForTests(): AnalyticsState {
  return readState();
}
