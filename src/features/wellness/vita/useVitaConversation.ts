/**
 * Conversación de Vita ligada a un módulo (KAN-167).
 *
 * Reutiliza el servicio de chat existente (`sendChatMessage`, mismo agente
 * Vita y mismo formato de respuesta) y añade el contexto acotado del módulo.
 * El cliente NO envía `threadId`: el backend deriva el hilo estable del JWT,
 * así ningún identificador del paciente viaja en el cuerpo.
 *
 * El historial se guarda por cuenta (espacio opaco) y módulo con la retención
 * de `history.ts`; el texto libre del usuario y las acciones solo viven en
 * memoria.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { CHAT_UNAVAILABLE_MESSAGE, sendChatMessage } from "../../../services/chat/chat-service";
import type { PendingVitaAttachment } from "../../../services/chat/vita-attachments-service";
import type { UserProfile } from "../../../types";
import { ApiError } from "../../../utils/apiClient";
import { getAccessToken } from "../../../utils/authApi";
import { isLegalConsentError, legalConsentMessage } from "../../../utils/legalConsents";
import { sessionUserId } from "../../../utils/sessionIdentity";
import type { VitaAction } from "../../../utils/vitaActions";
import { normalizeVitaActions } from "../../../utils/vitaActions";
import { useVitaSos } from "../../../components/chat/useVitaSos";
import { isSosUtterance } from "../sos/sos-store";
import { buildVitaModuleContext } from "./context";
import type { VitaModuleId, VitaModuleSummary } from "./context";
import { clearVitaHistory, loadVitaHistory, purgeVitaHistory, saveVitaHistory, vitaNamespace } from "./history";
import type { VitaHistoryMessage } from "./history";

/** Mensaje en pantalla: el persistido más datos efímeros de la sesión. */
export interface VitaLiveMessage extends VitaHistoryMessage {
  actions?: VitaAction[];
  /** Enlaza un reporte con su ejecución. Nunca se persiste. */
  executionId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let purgedThisSession = false;

/** Cuenta verificable: `sub` del JWT o un id UUID real. Nunca un fallback compartido. */
export function vitaAccountId(user: Partial<UserProfile> | undefined): string | null {
  const fromToken = sessionUserId(getAccessToken());
  if (fromToken) return fromToken;
  const id = user?.id?.trim();
  return id && UUID.test(id) ? id : null;
}

/** Identificadores del perfil que nunca deben quedar en el texto persistido. */
function profileTerms(user: Partial<UserProfile> | undefined): string[] {
  if (!user) return [];
  return [
    user.nombre, user.cedula, user.email, user.celular, user.ciudad,
    user.fam1Nombre, user.fam1Cel, user.fam1Email, user.fam2Nombre, user.fam2Cel, user.fam2Email,
  ].filter((value): value is string => typeof value === "string" && value.trim().length > 0);
}

export interface VitaSendInput {
  text: string;
  attachments?: PendingVitaAttachment[];
  /** Clave i18n de la sugerencia rápida (se persiste en lugar del texto). */
  promptKey?: string;
}

/**
 * Tipo de fallo del turno, para elegir copy y acción en la interfaz:
 * `offline` (sin red o petición sin respuesta), `consent` (falta
 * autorización legal) o `service` (el servicio respondió con error, vacío o
 * se agotó el tiempo).
 */
export type VitaFailureKind = "offline" | "service" | "consent";

export function vitaFailureKind(cause: unknown, online = typeof navigator === "undefined" ? true : navigator.onLine): VitaFailureKind {
  if (isLegalConsentError(cause)) return "consent";
  if (!online || (cause instanceof ApiError && cause.errorType === "network")) return "offline";
  return "service";
}

function visibleHistory(namespace: string | null, module: VitaModuleId) {
  return loadVitaHistory(namespace, module).filter((message) => !message.redacted);
}

/**
 * Contrato para el panel: `send` devuelve true al completar el turno.
 * `thinking` termina al aparecer el primer texto, `pending` abarca todo el
 * turno y `messages` actualiza la misma burbuja con cada fragmento.
 * `error` expone status/code/errorType y `notice` su mensaje de interfaz.
 * `cancel` aborta el turno y retira el fragmento, `clear` borra el historial.
 * `unsentIds` marca los mensajes del usuario cuyo turno falló (siguen en
 * pantalla), `failedId` es el último y `retry` lo reenvía con el mismo texto, sin duplicarlo. `failure` clasifica
 * el último fallo (sin red, servicio o consentimiento).
 * `replyId` es la última respuesta completada con éxito en esta sesión del
 * hook (nunca una del historial restaurado).
 */
export function useVitaConversation(module: VitaModuleId, summary?: VitaModuleSummary) {
  const reviewSos = useVitaSos();
  const { user } = useApp();
  const { t, lang } = useI18n();
  const accountId = vitaAccountId(user);
  const namespace = useMemo(() => vitaNamespace(accountId), [accountId]);
  const terms = useMemo(() => profileTerms(user), [user]);
  const termsRef = useRef(terms);
  termsRef.current = terms;
  const [messages, setMessages] = useState<VitaLiveMessage[]>(() => {
    if (!purgedThisSession) {
      purgeVitaHistory();
      purgedThisSession = true;
    }
    return visibleHistory(namespace, module);
  });
  const [pending, setPending] = useState(false);
  const [buffered, setBuffered] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState("");
  const [replyId, setReplyId] = useState<string | null>(null);
  // Mensajes del usuario cuyo turno falló: todos conservan su marca.
  const [unsentIds, setUnsentIds] = useState<readonly string[]>([]);
  const failedId = unsentIds.at(-1) ?? null;
  const [failure, setFailure] = useState<VitaFailureKind | null>(null);
  const request = useRef<{ controller: AbortController; botId: string } | null>(null);
  const messagesRef = useRef(messages);
  const summaryRef = useRef(summary);
  summaryRef.current = summary;
  const scope = `${namespace ?? "memoria"}:${module}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  // Cambio de cuenta o de módulo: se recarga su historial y se corta el turno en vuelo.
  useEffect(() => {
    const loaded = visibleHistory(namespace, module);
    messagesRef.current = loaded;
    setMessages(loaded);
    setNotice("");
    setError(null);
    setReplyId(null);
    setUnsentIds([]);
    setFailure(null);
    setPending(false);
    setThinking(false);
    return () => {
      request.current?.controller.abort();
      request.current = null;
    };
  }, [namespace, module]);

  const display = useCallback((next: VitaLiveMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const commit = useCallback((next: VitaLiveMessage[]) => {
    display(next);
    saveVitaHistory(namespace, module, next, termsRef.current);
  }, [display, namespace, module]);

  const send = useCallback(async ({ text, attachments = [], promptKey }: VitaSendInput) => {
    const value = text.trim();
    if (!value || request.current) return false;
    // KAN-137: una petición de ayuda urgente abre el SOS sin esperar a la IA.
    if (isSosUtterance(value)) reviewSos();
    const controller = new AbortController();
    const sourceScope = scopeRef.current;
    const botMessage: VitaLiveMessage = { id: crypto.randomUUID(), role: "bot", text: "", at: new Date().toISOString() };
    const turn = { controller, botId: botMessage.id };
    request.current = turn;
    setBuffered(false);
    setPending(true);
    setThinking(true);
    setNotice("");
    setError(null);
    setFailure(null);
    const userMessage: VitaLiveMessage = {
      id: crypto.randomUUID(), role: "user", text: value, at: new Date().toISOString(),
      ...(promptKey ? { promptKey } : {}),
      ...(attachments.length ? { attachments: attachments.length } : {}),
    };
    const sent = [...messagesRef.current, userMessage];
    // El primer render no espera serialización ni escritura en localStorage.
    display(sent);
    const isCurrent = () => request.current === turn && !controller.signal.aborted && scopeRef.current === sourceScope;
    let frame = 0;
    let backup = 0;
    let started = false;
    const cancelFrame = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(backup);
      frame = backup = 0;
    };
    const publish = () => {
      cancelFrame();
      if (isCurrent()) display([...sent, { ...botMessage }]);
    };
    controller.signal.addEventListener("abort", cancelFrame, { once: true });
    try {
      const result = await sendChatMessage(
        value, "", lang,
        attachments.map((file) => file.attachmentId),
        controller.signal,
        {
          moduleContext: buildVitaModuleContext(module, summaryRef.current),
          omitThreadId: true,
          onBuffered: () => { if (isCurrent()) setBuffered(true); },
          onToken: (token) => {
            if (!isCurrent()) return;
            botMessage.text += token;
            if (!started) {
              if (!botMessage.text.trim()) return;
              started = true;
              setThinking(false);
              publish();
            } else if (!frame) {
              frame = requestAnimationFrame(publish);
              // WKWebView puede retrasar los cuadros durante un gesto o al
              // desplegar el teclado. Límite de espera del siguiente fragmento.
              backup = window.setTimeout(publish, 100);
            }
          },
        },
      );
      if (!isCurrent()) return false;
      const answer = result?.answer?.trim() || result?.reply?.trim();
      if (!answer) throw new ApiError({ code: "CHAT_EMPTY_RESPONSE", message: CHAT_UNAVAILABLE_MESSAGE });
      commit([...sent, {
        ...botMessage, text: answer,
        actions: normalizeVitaActions(result.actions),
        executionId: result.executionId,
      }]);
      setReplyId(botMessage.id);
      return true;
    } catch (cause) {
      if (!isCurrent()) return false;
      setError(cause instanceof ApiError ? cause : new ApiError({ message: CHAT_UNAVAILABLE_MESSAGE }));
      const kind = vitaFailureKind(cause);
      setFailure(kind);
      if (kind === "consent") {
        // Sin autorización no hay turno: se retira el mensaje y se explica.
        commit(sent.slice(0, -1));
        setNotice(t(legalConsentMessage(cause)));
      } else {
        display(sent);
        setUnsentIds((ids) => [...ids, userMessage.id]);
        setNotice(t(CHAT_UNAVAILABLE_MESSAGE));
      }
      return false;
    } finally {
      cancelFrame();
      controller.signal.removeEventListener("abort", cancelFrame);
      if (request.current === turn) {
        request.current = null;
        setPending(false);
        setThinking(false);
      }
    }
  }, [commit, display, lang, module, t, reviewSos]);

  const cancel = useCallback(() => {
    const turn = request.current;
    if (!turn) return;
    request.current = null;
    turn.controller.abort();
    display(messagesRef.current.filter((message) => message.id !== turn.botId));
    setPending(false);
    setThinking(false);
  }, [display]);

  /**
   * Reenvía el mensaje que falló con el mismo texto. Solo aplica a mensajes
   * sin adjuntos (los adjuntos ya se consumieron) y con texto en memoria.
   */
  const retryable = (() => {
    const failed = failedId ? messages.find((message) => message.id === failedId) : undefined;
    return Boolean(failed && failed.text && !failed.attachments);
  })();
  const retry = useCallback(async () => {
    const failed = messagesRef.current.find((message) => message.id === failedId);
    if (!failed || !failed.text || failed.attachments || request.current) return false;
    setUnsentIds((ids) => ids.filter((id) => id !== failed.id));
    commit(messagesRef.current.filter((message) => message.id !== failed.id));
    return send({ text: failed.text, ...(failed.promptKey ? { promptKey: failed.promptKey } : {}) });
  }, [commit, failedId, send]);

  const clear = useCallback(() => {
    cancel();
    clearVitaHistory(namespace, module);
    display([]);
    setNotice("");
    setError(null);
    setUnsentIds([]);
    setFailure(null);
  }, [cancel, display, namespace, module]);

  return {
    messages, thinking, buffered, pending, error, notice, replyId, failedId, unsentIds, failure, retryable,
    send, retry, cancel, clear, scope, namespace,
  };
}
