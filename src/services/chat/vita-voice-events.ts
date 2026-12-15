import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import contract from "../../features/wellness/vita/pilot-catalog.json";
import { getApiBaseUrl } from "../../utils/apiBaseUrl";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";

/**
 * Etapas técnicas de una llamada con Vita, para diagnosticar fallos. Solo códigos del catálogo de
 * ai-service (`voice-events.json`): nunca frases, valores ni nombres de controles.
 * De mejor esfuerzo: no espera, no lanza y puede perder eventos.
 */
export const voiceStages = {
  session_open: ["opened", "unavailable", "forbidden", "timeout"],
  session_close: ["user_closed", "logout", "consent_withdrawn", "connection_lost", "error"],
  connection: ["connected", "lost", "error"],
  card_shown: ["shown", "expired", "error"],
  gesture: ["observed", "changed", "already_selected", "unverified", "interrupted", "invalid",
    "unsupported", "capture_required", "stale", "busy", "blocked", "cancelled", "inactive"],
  confirm: ["confirmed", "declined", "expired", "error"],
  receipt: ["received", "timeout", "error"],
  consent: ["voice_missing", "sensitive_missing", "unavailable"],
} as const;
export type VoiceStages = { [S in keyof typeof voiceStages]: (typeof voiceStages)[S][number] };

interface Details { since?: number; screen?: string; tool?: string }
interface VoiceEvent {
  id: string; stage: string; code: string; seq: number; elapsedMs?: number; screen?: string; tool?: string;
}
interface Recording {
  sessionId: string;
  owner: string;
  token: string;
  pending: VoiceEvent[];
  counts: Map<string, number>;
  sending: boolean;
  closed: boolean;
  failures: number;
  timer?: ReturnType<typeof setTimeout>;
}

const ENDPOINT = "/api/v1/vita/me/voice/events";
/** Espera corta: AI asigna el turno según cuándo llega el evento. */
const FLUSH_MS = 250;
const RETRY_MS = [1000, 5000, 30_000];
const MAX_BATCH = 50;
const screens = new Set<string>(contract.catalog.navigate);
const tools = new Set<string>([...Object.keys(contract.catalog), ...contract.catalog.capture]);
let current: Recording | undefined;
let version: Promise<string | undefined> | undefined;

/** `1.8.0+42` en el teléfono; nada en la web, que no tiene versión propia. */
function release() {
  version ??= Capacitor.isNativePlatform()
    ? App.getInfo().then(({ version: name, build }) => {
      const full = /^\d{1,8}$/.test(build) ? `${name}+${build}` : name;
      return /^\d{1,4}(\.\d{1,6}){1,3}(\+\d{1,8})?$/.test(full) ? full : undefined;
    }).catch(() => undefined)
    : Promise.resolve(undefined);
  return version;
}

/** Empieza a registrar una sesión Vita. Sustituye a la anterior. */
export function startVoiceEvents(sessionId: string, owner: string, token: string) {
  current = { sessionId, owner, token, pending: [], counts: new Map(), sending: false, closed: false, failures: 0 };
}

/** Anota una etapa de la sesión abierta. Sin sesión no hace nada. */
export function voiceEvent<S extends keyof VoiceStages>(stage: S, code: VoiceStages[S], details: Details = {}) {
  const recording = current;
  if (!recording) return;
  const key = `${stage}.${code}`;
  const seq = recording.counts.get(key) ?? 0;
  recording.counts.set(key, seq + 1);
  // Con la red caída se conservan las más recientes: cuentan cómo terminó la llamada.
  if (recording.pending.length >= MAX_BATCH) recording.pending.shift();
  const { since, screen, tool } = details;
  recording.pending.push({
    id: crypto.randomUUID(), stage, code, seq,
    ...(since === undefined ? {} : { elapsedMs: Math.min(3_600_000, Math.max(0, Math.round(performance.now() - since))) }),
    // Fuera del catálogo AI descartaría el evento entero.
    ...(screen && screens.has(screen) ? { screen } : {}),
    ...(tool && tools.has(tool) ? { tool } : {}),
  });
  if (!recording.failures) schedule(recording, FLUSH_MS);
}

/** Anota el cierre y deja de registrar. Lo pendiente se envía aunque la llamada ya no exista. */
export function endVoiceEvents(code: VoiceStages["session_close"]) {
  const recording = current;
  if (!recording) return;
  voiceEvent("session_close", code);
  current = undefined;
  recording.closed = true;
  schedule(recording, 0);
}

function schedule(recording: Recording, delay: number) {
  clearTimeout(recording.timer);
  recording.timer = setTimeout(() => void flush(recording), delay);
}

async function flush(recording: Recording) {
  if (recording.sending || !recording.pending.length) return;
  recording.sending = true;
  const events = recording.pending.slice(0, MAX_BATCH);
  let retry = false;
  try {
    const name = await release();
    const live = getAccessToken();
    const response = await fetch(getApiBaseUrl() + ENDPOINT, {
      method: "POST", keepalive: true, signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        // Tras cerrar sesión o cambiar de cuenta vale la credencial con la que se abrió la llamada.
        Authorization: `Bearer ${live && sessionUserId(live) === recording.owner ? live : recording.token}`,
      },
      body: JSON.stringify({ sessionId: recording.sessionId, ...(name ? { release: name } : {}), events }),
    });
    // 404: registro apagado en el servidor. No se insiste durante esta llamada.
    if (response.status === 404 && current === recording) current = undefined;
    if (response.status === 404) recording.pending = [];
    retry = response.status === 429 || response.status >= 500;
  } catch {
    retry = true;
  }
  recording.sending = false;
  if (retry) {
    const delay = RETRY_MS[recording.failures++];
    if (delay === undefined) {
      recording.pending = [];
      recording.failures = 0;
    } else schedule(recording, delay);
    return;
  }
  recording.failures = 0;
  const sent = new Set(events.map(event => event.id));
  recording.pending = recording.pending.filter(event => !sent.has(event.id));
  if (recording.pending.length) schedule(recording, recording.closed ? 0 : FLUSH_MS);
}
