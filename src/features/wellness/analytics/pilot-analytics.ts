import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { getApiBaseUrl } from "../../../utils/apiBaseUrl";
import { getAccessToken, sharedRefresh } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";

export const PILOT_ANALYTICS_AVAILABLE = import.meta.env.VITE_PILOT_ANALYTICS === "true";
export const PILOT_ANALYTICS_CONSENT_VERSION = "1.0";

const ENDPOINT = "/api/v1/analytics/pilot/events/batch";
const KEY_PREFIX = "antares.pilot-analytics.v1.";
const UUID_V4 = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MAX_PENDING = 100;
const BATCH_SIZE = 50;
const changes = new EventTarget();
const withdrawnInThisTab = new Set<string>();

type PlanEvent = { eventId: string; name: "plan_generado"; occurredAt: string };
type Submission = { id: string; recorded: boolean };
type State = {
  version: string;
  consentId: string;
  acceptedAt: string;
  submissions: Submission[];
  events: PlanEvent[];
  failures: number;
  retryAt: number;
  needsRefresh: boolean;
  blocked: boolean;
};

const storageKey = (owner: string) => KEY_PREFIX + encodeURIComponent(owner);
const currentOwner = () => sessionUserId(getAccessToken());
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_V4.test(value);
const isUtc = (value: unknown): value is string =>
  typeof value === "string" && UTC.test(value) && Number.isFinite(Date.parse(value));

function read(owner: string): State | null {
  if (!PILOT_ANALYTICS_AVAILABLE || currentOwner() !== owner || withdrawnInThisTab.has(owner)) return null;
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
        .filter((x) => x && x.name === "plan_generado" && isUuid(x.eventId) && isUtc(x.occurredAt))
        .map(({ eventId, name, occurredAt }) => ({ eventId, name, occurredAt })) : [],
      failures: Number.isInteger(s.failures) ? Math.min(10, Math.max(0, s.failures)) : 0,
      retryAt: Number.isFinite(s.retryAt) ? s.retryAt : 0,
      needsRefresh: s.needsRefresh === true,
      blocked: s.blocked === true,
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
  if (!accepted) {
    withdrawnInThisTab.add(owner);
    try {
      window.localStorage.removeItem(storageKey(owner));
      return true;
    } catch {
      // Aunque falle el almacenamiento, no volver a transmitir en esta sesión.
      return false;
    } finally {
      notify();
    }
  }
  if (read(owner)) return true;
  try {
    if (!write(owner, {
      version: PILOT_ANALYTICS_CONSENT_VERSION,
      consentId: crypto.randomUUID(), acceptedAt: new Date().toISOString(),
      submissions: [], events: [], failures: 0, retryAt: 0, needsRefresh: false, blocked: false,
    })) return false;
  } catch { return false; }
  withdrawnInThisTab.delete(owner);
  notify();
  return true;
}

export function clearPilotAnalyticsData(owner: string | null): void {
  if (!owner || currentOwner() !== owner) return;
  withdrawnInThisTab.add(owner);
  try { window.localStorage.removeItem(storageKey(owner)); }
  finally { notify(); }
}

export function notePilotPlanSubmission(owner: string, submissionId: string): void {
  if (!isUuid(submissionId)) return;
  const state = read(owner);
  const id = submissionId.toLowerCase();
  if (!state || state.submissions.some((item) => item.id === id)) return;
  state.submissions = [...state.submissions, { id, recorded: false }].slice(-MAX_PENDING);
  write(owner, state);
}

export function recordPilotPlanGenerated(owner: string, submissionId: string): void {
  if (!isUuid(submissionId)) return;
  const consentId = read(owner)?.consentId;
  if (!consentId) return;
  const occurredAt = new Date().toISOString();
  // En web dos pestañas pueden observar la misma generación. Una sola registra el evento.
  void serialize(owner, () => {
    const state = read(owner);
    if (state?.consentId !== consentId || state.events.length >= MAX_PENDING) return;
    const source = state.submissions.find((item) => item.id === submissionId.toLowerCase());
    if (!source || source.recorded) return;
    try {
      state.events.push({ eventId: crypto.randomUUID(), name: "plan_generado", occurredAt });
    } catch { return; }
    source.recorded = true;
    // La marca y el evento se guardan juntos, aun si la red no está disponible.
    if (write(owner, state)) notify();
  })?.catch(() => {});
}

type DeliveryResult = { status: number; retryAfter?: string | null };

async function postBatch(
  eligible: () => boolean,
  events: PlanEvent[],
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
    if (!state || state.blocked || !state.events.length || navigator.onLine === false) return;
    const delay = Math.max(state.retryAt, storageRetryAt) - Date.now();
    if (delay > 0) {
      timer = window.setTimeout(wake, Math.min(delay, 2_147_483_647));
      return;
    }

    const batch = state.events.slice(0, BATCH_SIZE);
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
        latest.failures = 0;
        latest.retryAt = 0;
        latest.needsRefresh = false;
      } else if ([0, 401, 408, 429].includes(status) || status >= 500) {
        latest.needsRefresh = status === 401;
        latest.failures = Math.min(10, latest.failures + 1);
        latest.retryAt = Date.now() + retryDelay(latest, retryAfter);
      } else {
        // El servidor no aceptó el lote. No reenviar indefinidamente un lote inválido.
        latest.blocked = true;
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
