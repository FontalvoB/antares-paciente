/**
 * Servicio modular de chat IA — Fase 9 (Asistente Clínico Unificado).
 *
 * El paciente conversa con "Antares AI" en un único hilo longitudinal
 * continuo; el backend .NET hace de puente (X-Internal-Key vive solo allí)
 * y delega la ejecución al AI Service. El frontend NUNCA llama al AI Service
 * directo: todo pasa por el Gateway (:5080) vía `apiFetch` (Bearer + refresh
 * single-flight + timeout + ProblemDetails → ApiError).
 *
 * - `sendChatMessage` → POST /api/v1/chat
 * - `sendChatFeedback` → POST /api/v1/chat/feedback
 * - `reportChatReply` → POST /api/v1/chat/reports
 * - `fetchThreadHistory` → GET /api/v1/threads/{threadId}/messages
 *
 * Errores: 401 (sesión inválida) se propaga como ApiError para que el puente
 * de sesión redirija al login; 502/503 (AI Service caído) se traducen a un
 * mensaje amigable en español; el resto se propaga intacto.
 *
 * verbatimModuleSyntax: type imports con `import type`.
 */

import { Capacitor } from "@capacitor/core";
import { apiFetch, ApiError, refreshAccessToken } from "../../utils/apiClient";
import { getApiBaseUrl } from "../../utils/apiBaseUrl";
import { getAccessToken } from "../../utils/authApi";
import { normalizeThreadHistory } from "../../utils/threadHistoryMetadata";
import {
  isLegalConsentError,
  assertLegalConsentOwner,
  legalConsentOwner,
  legalConsentResponseError,
  requireLegalConsent,
} from "../../utils/legalConsents";
import type { ChatLanguage } from "../../utils/threadApi";
import { readChatStream } from "../../utils/threadApi";
import type {
  ChatReportInput,
  ChatReportResult,
  ChatResult,
  ChatSendOptions,
  FeedbackRequest,
  FeedbackResult,
  ThreadState,
} from "./types";
import { recordPilotVitaQuery } from "../../features/wellness/analytics/pilot-analytics";

const CHAT_PATH = "/api/v1/chat";
const CHAT_FEEDBACK_PATH = "/api/v1/chat/feedback";
const CHAT_REPORTS_PATH = "/api/v1/chat/reports";

/** Límites del contrato de reportes. */
export const CHAT_REPORT_COMMENT_MAX = 1000;
const CHAT_REPORT_REPLY_MAX = 4000;
const CHAT_REPORT_EXECUTION_MAX = 128;

/** Mensaje amigable cuando el asistente no está disponible (502/503). */
export const CHAT_UNAVAILABLE_MESSAGE =
  "El asistente no está disponible en este momento. Inténtalo de nuevo en unos minutos.";

/**
 * Traduce 502/503 a mensaje amigable en español. Cualquier otro error
 * (401 sesión inválida, 4xx de negocio, timeout, red) se propaga intacto.
 */
function toFriendlyChatError(error: unknown): unknown {
  if (isLegalConsentError(error)) return error;
  if (
    error instanceof ApiError &&
    (error.status === 502 || error.status === 503)
  ) {
    return new ApiError({
      message: CHAT_UNAVAILABLE_MESSAGE,
      status: error.status,
      title: error.title,
      detail: error.detail,
      code: error.code,
      correlationId: error.correlationId,
      errors: error.errors,
      errorType: error.errorType,
    });
  }
  return error;
}

/**
 * Envía un mensaje al asistente clínico unificado.
 *
 * `language` (idioma de la app, 'es' | 'en'): señal explícita por turno que
 * el AI Service usa para responder en el idioma de la app — habilita cambiar
 * de idioma a mitad de conversación. Opcional: con backends anteriores el
 * campo extra se ignora (compatible hacia atrás).
 *
 * `supportsVita` (siempre true): opt-in obligatorio del cliente APP para que
 * el AI Service active el agente Vita (persona, tools y RAG). El backend
 * valida la autorización server-side (JWT `aud=app` + módulo habilitado); sin
 * este campo la ejecución cae en `agentTypeId=base` con `tools_used=[]` y
 * `rag_sources=[]`. Enviarlo no concede acceso por sí mismo.
 *
 * `options.moduleContext` (KAN-167): módulo de origen + resumen acotado del
 * estado visible, ya saneado por el llamador. Campo aditivo: un backend que
 * no lo conozca lo ignora. `options.omitThreadId` no envía `threadId` y deja
 * que el backend derive el hilo del JWT.
 *
 * @throws ApiError — 401 sesión inválida, 502/503 con mensaje amigable,
 *   resto propagado. Nunca retorna null: el llamador muestra error + reintento.
 */
export async function sendChatMessage(
  message: string,
  threadId: string,
  language?: ChatLanguage,
  attachmentIds?: string[],
  signal?: AbortSignal,
  options?: ChatSendOptions,
): Promise<ChatResult> {
  const text = message.trim();
  if (!text) throw new Error("El mensaje no puede estar vacío.");
  const omitThread = options?.omitThreadId === true;
  if (!omitThread && !threadId.trim()) throw new Error("El threadId no puede estar vacío.");
  const expectedUserId = legalConsentOwner();
  const body = {
    message: text,
    ...(omitThread ? {} : { threadId }),
    supportsVita: true,
    ...(attachmentIds?.length ? { attachmentIds } : {}),
    ...(language ? { language } : {}),
    ...(options?.moduleContext ? { moduleContext: options.moduleContext } : {}),
  };
  await requireLegalConsent("chat", language, signal);
  try {
    const webFetch = (globalThis as typeof globalThis & { CapacitorWebFetch?: typeof fetch }).CapacitorWebFetch;
    const stream = options?.onToken && !attachmentIds?.length && (!Capacitor.isNativePlatform() || webFetch);
    if (!stream) options?.onBuffered?.();
    const result = stream && options?.onToken
      ? await streamVitaTurn(webFetch ?? fetch, body, omitThread ? "" : threadId, expectedUserId, options.onToken, signal, options.onBuffered)
      // El endpoint JSON admite attachmentIds y funciona con el HTTP nativo sin SSE.
      : await apiFetch<ChatResult>(CHAT_PATH, {
        method: "POST",
        ...(options?.onToken || attachmentIds?.length ? { expectedUserId } : {}),
        ...(attachmentIds?.length || options?.onToken ? { timeoutMs: 65_000 } : {}),
        ...(signal ? { signal } : {}),
        body,
      });
    // AWA-170: cuenta la consulta respondida, solo con el módulo de origen.
    recordPilotVitaQuery(options?.moduleContext?.module);
    return result;
  } catch (error) {
    throw toFriendlyChatError(error);
  }
}

async function streamVitaTurn(
  transport: typeof fetch,
  payload: object,
  threadId: string,
  owner: string | null,
  onToken: (token: string) => void,
  callerSignal?: AbortSignal,
  onBuffered?: () => void,
): Promise<ChatResult> {
  const deadline = AbortSignal.timeout(65_000);
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  const send = () => {
    signal.throwIfAborted();
    assertLegalConsentOwner(owner);
    const token = getAccessToken();
    return transport(`${getApiBaseUrl()}${CHAT_PATH}/stream`, {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      credentials: "include",
      signal,
    });
  };
  try {
    let response = await send();
    // Un 401 anterior al stream se puede reintentar sin duplicar el turno.
    if (response.status === 401) {
      await response.body?.cancel();
      signal.throwIfAborted();
      assertLegalConsentOwner(owner);
      if (!await refreshAccessToken()) throw new ApiError({ status: 401, message: "Sesión no disponible." });
      response = await send();
    }
    if (!response.ok) {
      const consent = await legalConsentResponseError(response);
      await response.body?.cancel();
      throw consent ?? new ApiError({ status: response.status, message: CHAT_UNAVAILABLE_MESSAGE });
    }
    // Algunos gateways responden JSON al mismo POST. No reenviar un turno
    // que pudo haberse procesado ya, ni siquiera si el SSE se interrumpe.
    const contentType = response.headers.get("content-type")?.toLowerCase();
    if (contentType?.includes("application/json")) {
      onBuffered?.();
      const result = await response.json() as ChatResult;
      signal.throwIfAborted();
      assertLegalConsentOwner(owner);
      return result;
    }
    if (!response.body || !contentType?.includes("text/event-stream")) {
      await response.body?.cancel();
      throw new ApiError({ code: "CHAT_STREAM_INVALID", message: CHAT_UNAVAILABLE_MESSAGE });
    }
    return await readChatStream(response.body, threadId, { onToken }, owner, signal);
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    if (deadline.aborted) throw new ApiError({ message: "Request timed out", errorType: "TIMEOUT" });
    if (error instanceof TypeError) throw new ApiError({ message: CHAT_UNAVAILABLE_MESSAGE, errorType: "network" });
    throw error;
  }
}

/**
 * Registra la calificación de una respuesta del bot enlazada a su
 * `executionId` y `threadId` (1-5 estrellas; pulgar arriba = 5, pulgar
 * abajo = 1).
 *
 * @throws ApiError — 401 sesión inválida, 502/503 con mensaje amigable,
 *   resto propagado. Error de validación local via `Error` sin status.
 */
export async function sendChatFeedback(
  feedback: FeedbackRequest,
): Promise<FeedbackResult> {
  if (!feedback.executionId.trim()) {
    throw new Error("El executionId no puede estar vacío.");
  }
  if (!feedback.threadId.trim()) {
    throw new Error("El threadId no puede estar vacío.");
  }
  if (
    !Number.isInteger(feedback.rating) ||
    feedback.rating < 1 ||
    feedback.rating > 5
  ) {
    throw new Error("La calificación debe ser un entero entre 1 y 5.");
  }
  await requireLegalConsent("chat");
  try {
    return await apiFetch<FeedbackResult>(CHAT_FEEDBACK_PATH, {
      method: "POST",
      body: {
        executionId: feedback.executionId,
        threadId: feedback.threadId,
        rating: feedback.rating,
        ...(feedback.comment != null ? { comment: feedback.comment } : {}),
      },
    });
  } catch (error) {
    throw toFriendlyChatError(error);
  }
}

/** Recorta sin dejar medio emoji al final. */
function truncate(text: string, max: number): string {
  return text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
}

/**
 * Reporta una respuesta de Vita. El backend deriva usuario e hilo del JWT: solo
 * viajan los campos del contrato. No exige el consentimiento del chat, para que
 * se pueda reportar una respuesta ya visible aunque se haya retirado.
 *
 * @throws ApiError — se propaga intacto; la interfaz distingue el 429.
 */
export async function reportChatReply(input: ChatReportInput): Promise<ChatReportResult> {
  const replyText = truncate(input.replyText.trim(), CHAT_REPORT_REPLY_MAX);
  if (!replyText) throw new Error("La respuesta reportada no puede estar vacía.");
  const executionId = input.executionId?.trim();
  return apiFetch<ChatReportResult>(CHAT_REPORTS_PATH, {
    method: "POST",
    body: {
      // Un id recortado no identificaría nada: mejor ninguno.
      executionId: executionId && executionId.length <= CHAT_REPORT_EXECUTION_MAX ? executionId : null,
      reason: input.reason,
      comment: truncate(input.comment?.trim() ?? "", CHAT_REPORT_COMMENT_MAX) || null,
      replyText,
      source: input.source,
    },
  });
}

/**
 * Lee una página del hilo longitudinal continuo (paginación server-driven:
 * `limit` = tamaño de página, `before` = cursor desde el más nuevo;
 * omitidos = página más reciente).
 *
 * @throws ApiError — 401 sesión inválida, 502/503 con mensaje amigable,
 *   resto propagado. No degrada a null: el llamador decide (vacío honesto o
 *   error + reintento).
 */
export async function fetchThreadHistory(
  threadId: string,
  limit?: number,
  before?: number,
): Promise<ThreadState> {
  if (!threadId.trim()) throw new Error("El threadId no puede estar vacío.");
  const params = new URLSearchParams();
  if (limit != null) params.set("limit", String(limit));
  if (before != null) params.set("before", String(before));
  const query = params.toString();
  const path =
    `/api/v1/threads/${encodeURIComponent(threadId)}/messages` +
    (query ? `?${query}` : "");
  try {
    return normalizeThreadHistory(
      await apiFetch<ThreadState>(path, { method: "GET" }),
    );
  } catch (error) {
    throw toFriendlyChatError(error);
  }
}
