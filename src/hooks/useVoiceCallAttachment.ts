import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { sendChatMessage } from "../services/chat/chat-service";
import { isLegalConsentError, legalConsentMessage } from "../utils/legalConsents";
import { useVitaAttachmentDraft } from "./useVitaAttachmentDraft";

export type VoiceCallAttachmentStatus = "uploading" | "reading" | null;

export interface VoiceCallAttachment {
  status: VoiceCallAttachmentStatus;
  error: string;
  busy: boolean;
  share: (pick: () => File | null | Promise<File | null>) => Promise<void>;
}

/**
 * Archivo compartido durante una llamada con Vita. La voz no lee archivos, así
 * que el adjunto pasa por el lector de Vita del chat (el mismo servicio y las
 * mismas validaciones que el panel) y su lectura se entrega a la llamada con
 * `onRead`, para que Vita hable de él. El turno queda en el historial del chat.
 */
export function useVoiceCallAttachment(onRead: (reading: string) => void): VoiceCallAttachment {
  const { t, lang } = useI18n();
  const draft = useVitaAttachmentDraft("", "voice-call");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;

  useEffect(() => () => request.current?.abort(), []);

  const share = async (pick: () => File | null | Promise<File | null>) => {
    if (draft.phase || request.current) return;
    setError("");
    await draft.attach(pick);
    const files = draft.take();
    if (!files?.length) return;
    const controller = new AbortController();
    request.current = controller;
    setReading(true);
    try {
      const result = await sendChatMessage(
        t("Ayúdame a entender este archivo."), "", lang,
        files.map((file) => file.attachmentId), controller.signal, { omitThreadId: true },
      );
      const answer = result?.answer?.trim() || result?.reply?.trim();
      if (!answer) throw new Error("empty reading");
      if (!controller.signal.aborted) onReadRef.current(answer);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(isLegalConsentError(cause) ? t(legalConsentMessage(cause)) : t("Vita no pudo leer el archivo. Inténtalo de nuevo."));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setReading(false);
      }
    }
  };

  return {
    status: draft.phase === "uploading" ? "uploading" : reading ? "reading" : null,
    error: error || draft.error,
    busy: Boolean(draft.phase) || reading,
    share,
  };
}
