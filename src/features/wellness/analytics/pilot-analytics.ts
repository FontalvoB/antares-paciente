import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { getApiBaseUrl } from "../../../utils/apiBaseUrl";
import { getAccessToken, sharedRefresh } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";

export const PILOT_ANALYTICS_AVAILABLE = import.meta.env.VITE_PILOT_ANALYTICS === "true";
export const PILOT_ANALYTICS_CONSENT_VERSION = "2.1";

const ENDPOINT = "/api/v1/analytics/pilot/events/batch";
const KEY_PREFIX = "antares.pilot-analytics.v1.";
/** Inicio del registro en espera de la aceptación, por cuenta. Nunca se envía sin ella. */
const SIGNUP_PREFIX = "antares.pilot-analytics.signup.v1.";
/** Un inicio que no llega a aceptarse en este plazo se descarta. */
const SIGNUP_TTL_MS = 30 * 24 * 60 * 60_000;
const UUID_V4 = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MAX_PENDING = 100;
const MAX_KEYS = 1000;
const BATCH_SIZE = 50;
/** Espera ante una respuesta que no se resuelve sola (403, 404, 415…): no se descarta nada. */
const PERSISTENT_RETRY_MS = 30 * 60_000;
const changes = new EventTarget();
/** Aceptaciones retiradas en esta pestaña. Aunque el borrado falle, esa aceptación no vuelve a transmitir. */
const withdrawnConsents = new Set<string>();

// Catálogo v5.1 §7.2, idéntico a la lista permitida del backend (PilotAnalyticsBatch).
const PLAIN_EVENTS = [
  "registro_iniciado", "registro_completado", "objetivo_elegido", "plan_generado",
  "protocolo_completado", "cofre_abierto", "bateria_pregunta_mostrada", "bateria_completada",
  "sync_apple_ok", "sync_apple_error", "sos_activado", "racha_perdida", "nivel_subido",
] as const;
export const PILOT_STEPS = [
  "nutrition", "exercise", "hydration", "sleep", "fasting", "supplements", "mindfulness", "vitals",
] as const;
export const PILOT_MEASUREMENTS = [
  "weight", "waist", "blood_pressure", "heart_rate", "glucose", "spo2", "temperature", "body_fat", "steps", "sleep",
] as const;
export const PILOT_SOURCES = ["manual", "apple_health", "health_connect", "ble", "vita"] as const;
export const PILOT_MODULES = ["wellness", "nutrition", "exercise", "sleep", "vitals", "batteries"] as const;

type Of<T extends readonly string[]> = T[number];
export type PilotEventInput =
  | { name: Of<typeof PLAIN_EVENTS> }
  | { name: "paso_completado"; properties: { paso: Of<typeof PILOT_STEPS> } }
  | { name: "medicion_registrada"; properties: { tipo: Of<typeof PILOT_MEASUREMENTS>; origen: Of<typeof PILOT_SOURCES> } }
  | { name: "ia_consulta"; properties: { modulo: Of<typeof PILOT_MODULES> } };
type PilotEvent = PilotEventInput & { eventId: string; occurredAt: string };
type Submission = { id: string; recorded: boolean };
type Rewards = { localDate: string; level: number; streak: number; closed: boolean };
type State = {
  version: string;
  consentId: string;
  acceptedAt: string;
  submissions: Submission[];
  events: PilotEvent[];
  /** Claves locales de deduplicación por hecho lógico. Nunca salen del dispositivo. */
  keys: string[];
  /** Última instantánea de recompensas observada, para detectar transiciones. */
  rewards?: Rewards;
  /** Tamaño del próximo lote. Se divide ante un 400/413 para aislar el evento rechazado. */
  batchLimit: number;
  failures: number;
  retryAt: number;
  needsRefresh: boolean;
};

// Si la cola se llena, un evento de alto volumen cede su lugar a uno que no se repite (SOS, plan, cofre…).
const LOW_PRIORITY: ReadonlySet<string> = new Set([
  "bateria_pregunta_mostrada", "medicion_registrada", "ia_consulta", "sync_apple_ok", "sync_apple_error",
]);

const has = (list: readonly string[], value: unknown): boolean => typeof value === "string" && list.includes(value);
const plainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reconstruye el DTO del contrato: cualquier otro campo o valor se descarta. */
function toInput(value: unknown): PilotEventInput | null {
  if (!plainObject(value)) return null;
  const { name } = value;
  const props = plainObject(value.properties) ? value.properties : {};
  if (has(PLAIN_EVENTS, name)) return { name: name as Of<typeof PLAIN_EVENTS> };
  if (name === "paso_completado" && has(PILOT_STEPS, props.paso))
    return { name, properties: { paso: props.paso as Of<typeof PILOT_STEPS> } };
  if (name === "medicion_registrada" && has(PILOT_MEASUREMENTS, props.tipo) && has(PILOT_SOURCES, props.origen))
    return { name, properties: {
      tipo: props.tipo as Of<typeof PILOT_MEASUREMENTS>, origen: props.origen as Of<typeof PILOT_SOURCES>,
    } };
  if (name === "ia_consulta" && has(PILOT_MODULES, props.modulo))
    return { name, properties: { modulo: props.modulo as Of<typeof PILOT_MODULES> } };
  return null;
}

function toEvent(value: unknown): PilotEvent | null {
  const input = toInput(value);
  if (!input || !plainObject(value) || !isUuid(value.eventId) || !isUtc(value.occurredAt)) return null;
  return { eventId: value.eventId, ...input, occurredAt: value.occurredAt };
}

function toRewards(value: unknown): Rewards | undefined {
  if (!plainObject(value)) return undefined;
  const { localDate, level, streak, closed } = value;
  return typeof localDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
    && Number.isInteger(level) && Number.isInteger(streak) && typeof closed === "boolean"
    ? { localDate, level: level as number, streak: streak as number, closed } : undefined;
}

const storageKey = (owner: string) => KEY_PREFIX + encodeURIComponent(owner);
const currentOwner = () => sessionUserId(getAccessToken());
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_V4.test(value);
const isUtc = (value: unknown): value is string =>
  typeof value === "string" && UTC.test(value) && Number.isFinite(Date.parse(value));

function read(owner: string): State | null {
  if (!PILOT_ANALYTICS_AVAILABLE || currentOwner() !== owner) return null;
  const state = stored(owner);
  return state && !withdrawnConsents.has(state.consentId) ? state : null;
}

/** Estado guardado y validado, sin comprobar sesión ni retiradas. */
function stored(owner: string): State | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(storageKey(owner)) ?? "null") as State | null;
    if (!s || s.version !== PILOT_ANALYTICS_CONSENT_VERSION || !isUuid(s.consentId) || !isUtc(s.acceptedAt)) return null;
    return {
      version: s.version,
      consentId: s.consentId,
      acceptedAt: s.acceptedAt,
      submissions: Array.isArray(s.submissions) ? s.submissions.slice(-MAX_PENDING)
        .filter((x) => x && isUuid(x.id) && typeof x.recorded === "boolean")
        .map(({ id, recorded }) => ({ id, recorded })) : [],
      // Reconstruir el DTO: ni los metadatos locales ni propiedades extra salen del dispositivo.
      events: Array.isArray(s.events) ? s.events.slice(0, MAX_PENDING)
        .map(toEvent).filter((x): x is PilotEvent => x !== null) : [],
      keys: Array.isArray(s.keys) ? s.keys.filter((x): x is string => typeof x === "string").slice(-MAX_KEYS) : [],
      rewards: toRewards(s.rewards),
      batchLimit: Number.isInteger(s.batchLimit) ? Math.min(BATCH_SIZE, Math.max(1, s.batchLimit)) : BATCH_SIZE,
      failures: Number.isInteger(s.failures) ? Math.min(10, Math.max(0, s.failures)) : 0,
      retryAt: Number.isFinite(s.retryAt) ? s.retryAt : 0,
      needsRefresh: s.needsRefresh === true,
    };
  } catch {
    return null;
  }
}

function write(owner: string, state: State): boolean {
  try {
    window.localStorage.setItem(storageKey(owner), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function notify() { changes.dispatchEvent(new Event("change")); }

function serialize(owner: string, action: () => void): Promise<void> | void {
  if (navigator.locks) return navigator.locks.request(storageKey(owner), action);
  action();
}

export function hasPilotAnalyticsConsent(owner: string | null): boolean {
  return Boolean(owner && read(owner));
}

export function setPilotAnalyticsConsent(owner: string, accepted: boolean): boolean {
  if (!PILOT_ANALYTICS_AVAILABLE || currentOwner() !== owner) return false;
  if (!accepted) return withdraw(owner);
  // Otra pestaña ya aceptó: se adopta esa aceptación en lugar de sobrescribir su cola.
  if (read(owner)) {
    flushSignupStart(owner);
    return true;
  }
  try {
    if (!write(owner, {
      version: PILOT_ANALYTICS_CONSENT_VERSION,
      consentId: crypto.randomUUID(), acceptedAt: new Date().toISOString(),
      submissions: [], events: [], keys: [], batchLimit: BATCH_SIZE, failures: 0, retryAt: 0, needsRefresh: false,
    })) return false;
  } catch { return false; }
  notify();
  flushSignupStart(owner);
  return true;
}

/** Retira la aceptación guardada; aunque el borrado falle, esta pestaña deja de transmitirla. */
function withdraw(owner: string): boolean {
  const consentId = stored(owner)?.consentId;
  if (consentId) withdrawnConsents.add(consentId);
  try {
    window.localStorage.removeItem(storageKey(owner));
    return true;
  } catch {
    return false;
  } finally {
    notify();
  }
}

export function clearPilotAnalyticsData(owner: string | null): void {
  if (!owner || currentOwner() !== owner) return;
  try { window.localStorage.removeItem(SIGNUP_PREFIX + encodeURIComponent(owner)); } catch { /* Se retira igual. */ }
  withdraw(owner);
}

// --- Registro (AWA-170): `registro_iniciado` en espera y `registro_completado` ---------------------

/** `startedAt` solo existe mientras el inicio espera la aceptación; `closed` impide medirlo después. */
type Signup = { startedAt?: string; closed: boolean };
const signupKey = (owner: string) => SIGNUP_PREFIX + encodeURIComponent(owner);

function readSignup(owner: string): Signup | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(signupKey(owner)) ?? "null") as Signup | null;
    if (!plainObject(value)) return null;
    if (value.closed === true) return { closed: true };
    if (!isUtc(value.startedAt) || Date.now() - Date.parse(value.startedAt) > SIGNUP_TTL_MS) return { closed: true };
    return { startedAt: value.startedAt, closed: false };
  } catch {
    return null;
  }
}

function writeSignup(owner: string, value: Signup): void {
  try { window.localStorage.setItem(signupKey(owner), JSON.stringify(value)); } catch { /* Sin almacenamiento no se mide. */ }
}

/**
 * La cuenta con sesión abre por primera vez el cuestionario pagado en este dispositivo. Con la medición
 * aceptada se encola `registro_iniciado`; si no, la hora queda solo en el dispositivo hasta que la
 * persona acepte en ese mismo registro. Si envía el cuestionario sin aceptar, se descarta.
 */
export function notePilotSignupStart(owner: string): void {
  if (!PILOT_ANALYTICS_AVAILABLE || currentOwner() !== owner) return;
  if (!readSignup(owner)) writeSignup(owner, { startedAt: new Date().toISOString(), closed: false });
  flushSignupStart(owner);
}

/** Encola el inicio en espera con su hora real, solo con la aceptación vigente, y lo cierra. */
function flushSignupStart(owner: string): void {
  const consentId = read(owner)?.consentId;
  if (!consentId || !readSignup(owner)?.startedAt) return;
  void serialize(owner, () => {
    const state = read(owner);
    const startedAt = readSignup(owner)?.startedAt;
    if (state?.consentId !== consentId || !startedAt) return;
    try {
      if (append(state, { name: "registro_iniciado" }, startedAt, "registro_iniciado") && write(owner, state)) notify();
    } catch { return; }
    writeSignup(owner, { closed: true });
  })?.catch(() => {});
}

/** El servidor aceptó el cuestionario del registro. Sin aceptación, el inicio en espera se descarta. */
export function recordPilotSignupCompleted(owner: string): void {
  if (!PILOT_ANALYTICS_AVAILABLE || currentOwner() !== owner) return;
  if (read(owner)) {
    flushSignupStart(owner);
    recordPilotEvent({ name: "registro_completado" }, "registro_completado", owner);
  } else if (readSignup(owner)?.startedAt) {
    writeSignup(owner, { closed: true });
  }
}

export function notePilotPlanSubmission(owner: string, submissionId: string): void {
  if (!isUuid(submissionId)) return;
  const id = submissionId.toLowerCase();
  const consentId = read(owner)?.consentId;
  if (!consentId) return;
  void serialize(owner, () => {
    const state = read(owner);
    if (state?.consentId !== consentId || state.submissions.some((item) => item.id === id)) return;
    state.submissions = [...state.submissions, { id, recorded: false }].slice(-MAX_PENDING);
    write(owner, state);
  })?.catch(() => {});
}

/** Añade un evento a la cola si cabe y su clave lógica no se registró antes. */
function append(state: State, input: PilotEventInput, occurredAt: string, key?: string): boolean {
  if (key && state.keys.includes(key)) return false;
  if (state.events.length >= MAX_PENDING) {
    const evict = LOW_PRIORITY.has(input.name) ? -1 : state.events.findIndex((item) => LOW_PRIORITY.has(item.name));
    if (evict < 0) return false;
    state.events.splice(evict, 1);
  }
  const event = toEvent({ ...input, eventId: crypto.randomUUID(), occurredAt });
  if (!event) return false;
  state.events.push(event);
  if (key) state.keys = [...state.keys, key].slice(-MAX_KEYS);
  return true;
}

/**
 * Captura un evento del catálogo para la cuenta con sesión, solo con la medición aceptada.
 * `key` identifica el hecho lógico (p. ej. el ID del servidor) para no contarlo dos veces
 * si la pantalla se repite, hay reintentos o dos pestañas lo observan.
 */
export function recordPilotEvent(input: PilotEventInput, key?: string, owner: string | null = currentOwner()): void {
  if (!owner || !toInput(input)) return;
  const consentId = read(owner)?.consentId;
  if (!consentId) return;
  const occurredAt = new Date().toISOString();
  void serialize(owner, () => {
    const state = read(owner);
    if (state?.consentId !== consentId) return;
    try {
      if (append(state, input, occurredAt, key) && write(owner, state)) notify();
    } catch { /* Sin UUID o almacenamiento no se captura; la app sigue igual. */ }
  })?.catch(() => {});
}

export function recordPilotPlanGenerated(owner: string, submissionId: string): void {
  if (!isUuid(submissionId)) return;
  const consentId = read(owner)?.consentId;
  if (!consentId) return;
  const occurredAt = new Date().toISOString();
  // En web dos pestañas pueden observar la misma generación. Una sola registra el evento.
  void serialize(owner, () => {
    const state = read(owner);
    if (state?.consentId !== consentId) return;
    const source = state.submissions.find((item) => item.id === submissionId.toLowerCase());
    if (!source || source.recorded) return;
    try {
      if (!append(state, { name: "plan_generado" }, occurredAt)) return;
    } catch { return; }
    source.recorded = true;
    // La marca y el evento se guardan juntos, aun si la red no está disponible.
    if (write(owner, state)) notify();
  })?.catch(() => {});
}

// Módulo de origen de Vita → dimensión `modulo`. Sin módulo o sin equivalente: `wellness`.
const VITA_MODULES: Readonly<Record<string, Of<typeof PILOT_MODULES>>> = {
  diet: "nutrition", exercise: "exercise", vitals: "vitals", assessments: "batteries",
};

/** Una consulta a Vita respondida por el servidor. Nunca registra el texto ni el contexto. */
export function recordPilotVitaQuery(module?: string): void {
  const modulo = module && Object.hasOwn(VITA_MODULES, module) ? VITA_MODULES[module] : "wellness";
  recordPilotEvent({ name: "ia_consulta", properties: { modulo } });
}

export type PilotRewardsSnapshot = {
  today: { localDate: string; closed: boolean };
  level: number;
  streak: number;
};

/**
 * Compara la instantánea de recompensas confirmada por el servidor con la anterior de esta
 * cuenta en este dispositivo. Solo una transición observada con la medición aceptada cuenta:
 * la primera instantánea fija la base y no emite nada.
 */
export function observePilotRewards(owner: string, snapshot: PilotRewardsSnapshot): void {
  const next = toRewards({ ...snapshot.today, level: snapshot.level, streak: snapshot.streak });
  const consentId = read(owner)?.consentId;
  if (!next || !consentId) return;
  const occurredAt = new Date().toISOString();
  void serialize(owner, () => {
    const state = read(owner);
    if (state?.consentId !== consentId) return;
    const prev = state.rewards;
    const changed = !prev || (Object.keys(next) as (keyof Rewards)[]).some((field) => prev[field] !== next[field]);
    if (!changed) return;
    const sameDay = prev?.localDate === next.localDate;
    // Una lectura anterior que llega tarde (sondeo frente a escritura) no mueve la base: dentro de un
    // día el saldo, la racha y el cierre solo avanzan, y una fecha anterior es siempre obsoleta.
    if (prev && (next.localDate < prev.localDate || (sameDay && (next.level < prev.level ||
      next.streak < prev.streak || (prev.closed && !next.closed))))) return;
    try {
      if (prev && next.level > prev.level) append(state, { name: "nivel_subido" }, occurredAt, `nivel:${next.level}`);
      // El servidor cuenta la racha hasta hoy o ayer: solo se pierde al cambiar de día.
      if (prev && !sameDay && prev.streak > 0 && next.streak < prev.streak)
        append(state, { name: "racha_perdida" }, occurredAt, `racha:${next.localDate}`);
      if (prev && sameDay && !prev.closed && next.closed)
        append(state, { name: "protocolo_completado" }, occurredAt, `protocolo:${next.localDate}`);
    } catch { /* Se conserva la base; el evento no se inventa más tarde. */ }
    state.rewards = next;
    if (write(owner, state)) notify();
  })?.catch(() => {});
}

type DeliveryResult = { status: number; retryAfter?: string | null };

async function postBatch(
  eligible: () => boolean,
  events: PilotEvent[],
  signal: AbortSignal,
  needsRefresh: boolean,
): Promise<DeliveryResult> {
  const send = async (): Promise<DeliveryResult> => {
    if (signal.aborted || !eligible()) return { status: 401 };
    const token = getAccessToken();
    if (!token) return { status: 401 };
    const response = await fetch(`${getApiBaseUrl()}${ENDPOINT}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
    return { status: response.status, retryAfter: response.headers.get("Retry-After") };
  };

  try {
    const response = needsRefresh ? { status: 401 } : await send();
    if (response.status !== 401 || signal.aborted || !eligible()) return response;
    // Usa el refresh compartido sin forzar un logout desde una tarea de analítica.
    const refreshed = await sharedRefresh();
    return refreshed.result && eligible() && !signal.aborted ? await send() : response;
  } catch {
    return { status: 0 };
  }
}

function retryDelay(state: State, header?: string | null): number {
  const value = header?.trim() ?? "";
  const serverDelay = /^\d+$/.test(value) ? Number(value) * 1000
    : value ? Date.parse(value) - Date.now() : 0;
  const backoff = Math.min(60_000, 2000 * 2 ** (state.failures - 1));
  return Math.max(backoff + Math.floor(Math.random() * backoff / 4), Number.isFinite(serverDelay) ? serverDelay : 0);
}

export function startPilotAnalyticsDelivery(owner: string): () => void {
  if (!PILOT_ANALYTICS_AVAILABLE) return () => {};
  let stopped = false;
  let timer: number | undefined;
  let active: { controller: AbortController; consentId: string } | undefined;
  let storageRetryAt = 0;

  const wake = () => {
    window.clearTimeout(timer);
    if (stopped) return;
    const state = read(owner);
    if (active) {
      if (state?.consentId !== active.consentId) active.controller.abort();
      return;
    }
    if (!state || !state.events.length || navigator.onLine === false) return;
    const delay = Math.max(state.retryAt, storageRetryAt) - Date.now();
    if (delay > 0) {
      timer = window.setTimeout(wake, Math.min(delay, 2_147_483_647));
      return;
    }

    const batch = state.events.slice(0, state.batchLimit);
    const { consentId } = state;
    const controller = new AbortController();
    active = { controller, consentId };
    const eligible = () => !stopped && read(owner)?.consentId === consentId;
    void postBatch(eligible, batch, controller.signal, state.needsRefresh).then(({ status, retryAfter }) => serialize(owner, () => {
      const latest = read(owner);
      if (stopped || controller.signal.aborted || latest?.consentId !== consentId) return;
      if (status === 204) {
        const acknowledged = new Set(batch.map((item) => item.eventId));
        latest.events = latest.events.filter((item) => !acknowledged.has(item.eventId));
        latest.batchLimit = BATCH_SIZE;
        latest.failures = 0;
        latest.retryAt = 0;
        latest.needsRefresh = false;
      } else if ([0, 401, 408, 429].includes(status) || status >= 500) {
        latest.needsRefresh = status === 401;
        latest.failures = Math.min(10, latest.failures + 1);
        latest.retryAt = Date.now() + retryDelay(latest, retryAfter);
      } else if (status === 400 || status === 413) {
        // El backend rechaza el lote entero. Se divide hasta aislar el evento inválido (p. ej. un reloj
        // adelantado más de cinco minutos) y solo ese se descarta; el resto se sigue entregando.
        if (batch.length > 1) latest.batchLimit = Math.ceil(batch.length / 2);
        else latest.events = latest.events.filter((item) => item.eventId !== batch[0].eventId);
        latest.failures = 0;
        latest.retryAt = 0;
      } else {
        // 403, 404, 415 u otra respuesta inesperada: se conserva la cola y se reintenta mucho más tarde.
        latest.failures = Math.min(10, latest.failures + 1);
        latest.retryAt = Date.now() + PERSISTENT_RETRY_MS;
      }
      if (!write(owner, latest)) storageRetryAt = Date.now() + 60_000;
    })).catch(() => {
      storageRetryAt = Date.now() + 60_000;
    }).finally(() => {
      active = undefined;
      wake();
    });
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey(owner)) wake();
  };
  changes.addEventListener("change", wake);
  window.addEventListener("online", wake);
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", wake);
  const resume = Capacitor.isNativePlatform() ? App.addListener("resume", wake).catch(() => null) : null;
  wake();
  return () => {
    stopped = true;
    active?.controller.abort();
    window.clearTimeout(timer);
    changes.removeEventListener("change", wake);
    window.removeEventListener("online", wake);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", wake);
    void resume?.then((handle) => handle?.remove()).catch(() => {});
  };
}
