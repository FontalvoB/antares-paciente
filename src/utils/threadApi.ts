import { createSseParser } from "./sse";
import { ApiError, apiFetch } from "./apiClient";
import { sessionUserId } from "./sessionIdentity";
import { normalizeThreadHistory } from "./threadHistoryMetadata";
import type { ClearedThread, ThreadHistoryMetadata } from "./threadHistoryMetadata";
import { normalizeVitaActions } from "./vitaActions";
import type { VitaAction } from "./vitaActions";
import type { HistoryMessage } from "./chatHistory";
import { Capacitor } from "@capacitor/core";
import { getAccessToken } from "./authApi";
import { getApiBaseUrl } from "./apiBaseUrl";
import type { ChatImageAttachment, ChatSuggestion } from "../types";
import type { ChatResult } from "../services/chat/types";
export type { ChatResult } from "../services/chat/types";
import { assertLegalConsentOwner, legalConsentOwner, legalConsentResponseError, requireLegalConsent } from "./legalConsents";
import { recordPilotVitaQuery } from "../features/wellness/analytics/pilot-analytics";

/** Idioma de la app ('es' | 'en'), espejo de `Language` en i18n/I18nContext. */
export type ChatLanguage = "es" | "en";

/** Mensaje individual del historial del thread (rol user | bot). */
export interface ThreadMessage extends HistoryMessage {
  role: string;
  text: string;
}

/** Resumen del historial de un thread devuelto por el backend .NET (proxy → AI Service). */
export interface ThreadState extends ThreadHistoryMetadata {
  threadId: string;
  messageCount: number;
  lastMessage: string | null;
  voiceSyncStatus?: "synchronized" | "processing" | "unavailable" | "busy" | null;
  /** ¿Quedan páginas más antiguas por cargar? (paginación server-driven). */
  hasMore?: boolean;
  /** Cursor de la próxima página (offset desde el más nuevo); null = no hay más. */
  nextCursor?: number | null;
  /**
   * Página de mensajes solicitada (cronológica, el más antiguo primero; el
   * backend pagina sobre los mensajes visibles). Ausente/null con backends
   * anteriores: en ese caso el consumidor cae al fallback de `lastMessage`.
   */
  messages?: ThreadMessage[] | null;
}

/**
 * Lee el estado del thread estable del paciente vía el backend .NET
 * (GET /api/v1/threads/{threadId}/messages). El frontend NUNCA llama al
 * AI Service directo: el backend hace de puente (X-Internal-Key vive solo
 * allí). La paginación es server-driven: `limit` (tamaño de página) y
 * `before` (cursor desde el más nuevo; omitido/null = página más reciente).
 * Devuelve null si el thread no existe, el backend falla o la respuesta no
 * es parseable (degradación a chat vacío, nunca romper).
 */
export async function fetchThreadState(
  threadId: string,
  userId: string,
  options: { limit?: number; before?: number | null; syncVoice?: boolean; signal?: AbortSignal } = {},
): Promise<ThreadState | null> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 10_000);
  try {
    if (options.signal?.aborted) return null;
    const accessToken = getAccessToken();
    const params = new URLSearchParams();
    params.set("userId", userId);
    if (options.limit != null) params.set("limit", String(options.limit));
    if (options.before != null) params.set("before", String(options.before));
    // Opt-in de capacidad. BACK decide si el consentimiento actual autoriza sync;
    // nunca impedir la lectura de texto por falta de consentimiento de voz.
    if (options.syncVoice != null) params.set("syncVoice", String(options.syncVoice));
    const url = `${getApiBaseUrl()}/api/v1/threads/${encodeURIComponent(threadId)}/messages?${params.toString()}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: accessToken
        ? { Authorization: `Bearer ${accessToken}` }
        : undefined,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ThreadState;
    if (controller.signal.aborted || accessToken !== getAccessToken()) return null;
    return normalizeThreadHistory(data);
  } catch (error) {
    if (!controller.signal.aborted) console.warn("[thread] No se pudo cargar el historial del thread:", error);
    return null;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

/** Borrado del propietario JWT; sin cuerpo, userId ni consentimiento de lectura. */
export async function clearThreadMessages(threadId: string, signal?: AbortSignal): Promise<ClearedThread> {
  const result = await apiFetch<ClearedThread>(`/api/v1/threads/${encodeURIComponent(threadId)}/messages`, {
    method: "DELETE", signal, expectedUserId: sessionUserId(getAccessToken()),
  });
  if (!result) throw new Error("History deletion was not confirmed");
  const state = normalizeThreadHistory(result);
  if (state.threadId !== threadId || state.historyRevision == null || !state.clearedAt || !Number.isFinite(Date.parse(state.clearedAt))
    || !["manual", "monthly"].includes(state.resetReason ?? "")) {
    throw new Error("History deletion was not confirmed");
  }
  return state;
}

/**
 * Normaliza de forma tolerante las sugerencias del asistente: el AI Service
 * emite snake_case (`cta_text`) y el DTO TypeScript espera `ctaText`
 * (agente-asistente-citas D2). Entradas malformadas se descartan.
 */
export function normalizeSuggestions(raw: unknown): ChatSuggestion[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ChatSuggestion[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    const ctaText = rec.ctaText ?? rec.cta_text;
    if (typeof rec.type !== "string" || typeof ctaText !== "string") continue;
    out.push({
      type: rec.type,
      ctaText,
      reason: typeof rec.reason === "string" ? rec.reason : null,
      urgency: typeof rec.urgency === "string" ? rec.urgency : undefined,
    });
  }
  return out;
}

/** Cuerpo JSON de chat: texto + adjunto de imagen opcional (D3). */
function chatBody(
  message: string,
  threadId: string,
  image?: ChatImageAttachment,
  language?: ChatLanguage,
): string {
  return JSON.stringify({
    message,
    threadId,
    supportsVita: true,
    ...(image
      ? { imageData: image.base64, imageMimeType: image.mimeType }
      : {}),
    // Idioma de la app (señal explícita por turno): permite cambiar de
    // idioma a mitad de conversación. Con backends anteriores el campo
    // extra se ignora (compatible hacia atrás).
    ...(language ? { language } : {}),
  });
}

/**
 * Envía un mensaje de chat al backend .NET (POST /api/v1/chat).
 * El backend inyecta la identidad del usuario desde el JWT y delega
 * la ejecución al AI Service persistiendo el estado en LangGraph.
 * La imagen opcional viaja en el cuerpo (`imageData`/`imageMimeType`): con
 * backends anteriores los campos extra se ignoran (compatible hacia atrás).
 */
export async function sendChatMessage(
  message: string,
  threadId: string,
  image?: ChatImageAttachment,
  language?: ChatLanguage,
  signal?: AbortSignal,
): Promise<ChatResult> {
  const owner = legalConsentOwner();
  await requireLegalConsent("chat", language, signal);
  assertLegalConsentOwner(owner);
  const token = getAccessToken();
  const res = await fetch(`${getApiBaseUrl()}/api/v1/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: chatBody(message, threadId, image, language),
    signal,
  });
  assertLegalConsentOwner(owner);

  if (!res.ok) {
    const consentError = await legalConsentResponseError(res);
    if (consentError) throw consentError;
    let errorMsg = `Error al enviar mensaje (${res.status})`;
    try {
      const data = (await res.json()) as Record<string, unknown>;
      if (data && typeof data.error === "string") errorMsg = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(errorMsg);
  }

  const result = (await res.json()) as ChatResult;
  assertLegalConsentOwner(owner);
  recordPilotVitaQuery();
  // El .NET devuelve camelCase; la normalización es defensiva para aceptar
  // también passthrough directo del AI Service (snake_case).
  return { ...result, suggestions: normalizeSuggestions(result.suggestions), actions: normalizeVitaActions(result.actions) };
}

export interface LabExamUploadResult {
  batchId: string;
  summary: string;
  measurementCount: number;
  detectedMetrics: string[];
  storageKey?: string | null;
  /** OCR pendiente de contrastar con el original; nunca equivale a validación clínica. */
  verificationStatus?: string | null;
  documentId?: string | null;
  extractionStorageKey?: string | null;
  extractedMetrics?: Array<{
    metricName: string;
    metricCode?: string | null;
    value: number;
    unitSymbol?: string | null;
    observedAt?: string | null;
    source: "ocr_unverified";
  }>;
}

/**
 * Sube un archivo de examen de laboratorio (imagen o PDF) al backend .NET
 * (POST /api/v1/lab-exams). El backend valida, comprime, almacena en S3,
 * extrae candidatos mediante el AI Service. El original se conserva como
 * documento; los candidatos pendientes no son mediciones clínicas verificadas.
 */
export async function uploadLabExam(
  file: File,
  threadId?: string,
  language: "es" | "en" = "es",
): Promise<LabExamUploadResult> {
  const owner = legalConsentOwner();
  await requireLegalConsent("lab", language);
  assertLegalConsentOwner(owner);
  const token = getAccessToken();
  const formData = new FormData();
  formData.append("file", file);
  if (threadId) {
    formData.append("threadId", threadId);
  }
  formData.append("language", language);

  const res = await fetch(`${getApiBaseUrl()}/api/v1/lab-exams`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: formData,
  });
  assertLegalConsentOwner(owner);

  if (!res.ok) {
    const consentError = await legalConsentResponseError(res);
    if (consentError) throw consentError;
    let errorMsg = `Error al procesar el examen (${res.status})`;
    try {
      const data = (await res.json()) as Record<string, unknown>;
      if (data) {
        if (typeof data.error === "string") {
          errorMsg = data.error;
        } else if (typeof data.error === "object" && data.error !== null) {
          const errObj = data.error as Record<string, unknown>;
          if (typeof errObj.message === "string") {
            errorMsg = errObj.message;
          }
        } else if (typeof data.message === "string") {
          errorMsg = data.message;
        }
      }
    } catch {
      /* ignore */
    }

    if (!errorMsg || errorMsg.startsWith("Error al procesar")) {
      if (res.status === 422) {
        errorMsg =
          "El archivo no pudo ser procesado o excede el límite permitido.";
      } else if (res.status === 502) {
        errorMsg =
          "El servicio de IA no pudo procesar el examen de laboratorio.";
      } else if (res.status === 500) {
        errorMsg = "No fue posible procesar la solicitud.";
      }
    }

    throw new Error(errorMsg);
  }

  const result = (await res.json()) as LabExamUploadResult;
  assertLegalConsentOwner(owner);
  return result;
}

export interface StreamCallbacks {
  /** Cada fragmento de texto del agente, en orden, para pintado en vivo. */
  onToken?: (token: string) => void;
}

/**
 * Chat con streaming SSE vía el backend .NET (POST /api/v1/chat/stream,
 * relay crudo del AI Service). Lanza si el HTTP falla (el llamador cae al
 * fallback local). Robusto a líneas JSON cortadas entre chunks de red.
 *
 * Consolidación canónica (agente-asistente-citas D1.2): el evento `done`
 * trae `answer` con la respuesta final del turno y `suggestions`; el
 * llamador SOBREESCRIBE el texto acumulado con `answer`, eliminando las
 * pasadas duplicadas que el servidor emitiera alrededor de tool-calls.
 */
export async function streamChatMessage(
  message: string,
  threadId: string,
  callbacks: StreamCallbacks = {},
  image?: ChatImageAttachment,
  language?: ChatLanguage,
  signal?: AbortSignal,
): Promise<ChatResult> {
  const owner = legalConsentOwner();
  // Nativo + CapacitorHttp: el fetch del WebView está parcheado (HTTP nativo,
  // sin streaming de body) — SSE se degradaría a buffering completo. Fallback
  // C1 (design): chat síncrono en nativo, el texto llega en un solo bloque.
  const nativeFetch = (window as Window & { CapacitorWebFetch?: typeof fetch }).CapacitorWebFetch;
  if (Capacitor.isNativePlatform() && !nativeFetch) {
    const result = await sendChatMessage(message, threadId, image, language, signal);
    assertLegalConsentOwner(owner);
    if (result.reply) callbacks.onToken?.(result.reply);
    return result;
  }

  await requireLegalConsent("chat", language, signal);
  assertLegalConsentOwner(owner);
  const token = getAccessToken();
  const res = await (nativeFetch ?? fetch)(`${getApiBaseUrl()}/api/v1/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: chatBody(message, threadId, image, language),
    signal,
  });
  assertLegalConsentOwner(owner);

  if (!res.ok || !res.body) {
    const consentError = await legalConsentResponseError(res);
    if (consentError) throw consentError;
    throw new Error(`Error al enviar mensaje (${res.status})`);
  }

  const result = await readChatStream(res.body, threadId, callbacks, owner, signal);
  recordPilotVitaQuery();
  return result;
}

/** Consume el contrato SSE común del gateway y consolida la respuesta final. */
export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  threadId: string,
  callbacks: StreamCallbacks,
  owner: string | null,
  signal?: AbortSignal,
): Promise<ChatResult> {
  let reply = "";
  const terminal: { answer: string | null } = { answer: null };
  let suggestions: ChatSuggestion[] | null = null;
  let outThreadId = threadId;
  let executionId: string | undefined;
  let streamError: string | null = null;
  let completed = false;
  let actions: VitaAction[] = [];
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser((event, data) => {
    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(data); } catch { return; }
    if (!parsed || typeof parsed !== "object") return;
    const type = parsed.type ?? event;
    if (type === "error") { streamError = "El asistente no pudo completar la respuesta. Inténtalo de nuevo."; return; }
    const piece = parsed.content ?? parsed.token;
    if (type === "token" && typeof piece === "string") {
      reply += piece; callbacks.onToken?.(piece);
    }
    if (type === "done") {
      completed = true;
      if (typeof parsed.answer === "string") terminal.answer = parsed.answer;
      suggestions = normalizeSuggestions(parsed.suggestions);
      actions = normalizeVitaActions(parsed.actions);
    }
    if (typeof parsed.thread_id === "string") outThreadId = parsed.thread_id;
    if (typeof parsed.execution_id === "string") executionId = parsed.execution_id;
  });
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    for (;;) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      assertLegalConsentOwner(owner);
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode(), true);
  } finally {
    signal?.removeEventListener("abort", abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (streamError) throw new ApiError({ code: "CHAT_STREAM_FAILED", message: streamError });
  if (!completed) throw new ApiError({ code: "CHAT_STREAM_INTERRUPTED", message: "La respuesta se interrumpió. Inténtalo de nuevo." });
  const { answer } = terminal;
  if (!reply.trim() && !answer?.trim()) throw new ApiError({ code: "CHAT_EMPTY_RESPONSE", message: "El agente no respondió." });
  return {
    reply: answer?.trim() ? answer : reply,
    answer,
    threadId: outThreadId,
    executionId,
    suggestions,
    actions,
  };
}
