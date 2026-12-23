import { Capacitor } from "@capacitor/core";
import { startDictation } from "./dictation";
import { requireLegalConsent } from "../../../utils/legalConsents";
import { chatTextForDisplay } from "../../../utils/chatNutritionVisibility";
import { useCallback, useEffect, useRef, useState } from "react";
import { IonButton, IonIcon, IonModal } from "@ionic/react";
import { micOutline, volumeHighOutline } from "ionicons/icons";
import { useSpeechAssistant } from "../../../hooks/useSpeechAssistant";
import { useI18n } from "../../../i18n/I18nContext";
import { VitaReportAction } from "./VitaReportAction";
import { onQuickVoice, setQuickActive, setOrbState } from "./quick-store";

interface Props {
  busy: boolean;
  send(input: { text: string }): Promise<boolean>;
  reply?: { id: string; text: string; executionId?: string };
  onChat(): void;
}

export function QuickVoice(props: Props) {
  const { busy, onChat } = props;
  const { lang } = useI18n();
  const pending = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => onQuickVoice(() => {
    if (busy) return onChat();
    if (pending.current || open) return;
    const controller = new AbortController();
    pending.current = controller;
    setQuickActive(true);
    void requireLegalConsent("voice", lang, controller.signal).then(() => {
      if (!controller.signal.aborted) setOpen(true);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setQuickActive(false);
      onChat();
    }).finally(() => { pending.current = null; });
  }), [busy, onChat, lang, open]);
  useEffect(() => () => { pending.current?.abort(); setQuickActive(false); }, []);
  const close = () => { setOpen(false); setQuickActive(false); };
  return open ? <VoiceSheet {...props} close={close} /> : null;
}

function VoiceSheet({ send, reply, onChat, close }: Props & { close(): void }) {
  const { t, lang } = useI18n();
  const previous = useRef(reply?.id);
  const [phase, setPhase] = useState<"listen" | "review" | "waiting" | "sent" | "failed" | "error">("listen");
  const [words, setWords] = useState("");
  const finish = useCallback((text: string) => { setWords(text); setPhase("review"); }, []);
  const fail = useCallback(() => setPhase(current => current === "listen" ? "error" : current), []);
  const { state, startListening, stopListening, speak, transcript, supported } = useSpeechAssistant({
    lang: lang === "en" ? "en" : "es",
    onFinalTranscript: finish,
    onError: fail,
  });
  useEffect(() => {
    if (phase !== "listen" || supported === null) return;
    if (Capacitor.getPlatform() === "ios") {
      return startDictation(lang, setWords, () => setPhase(current => current === "listen" ? "review" : current), fail);
    }
    if (!supported) { setPhase("error"); return; }
    startListening();
    const timer = window.setTimeout(() => setPhase("review"), 20000);
    return () => { window.clearTimeout(timer); stopListening(); };
  }, [phase, supported, startListening, stopListening, lang, fail]);
  useEffect(() => {
    setOrbState(state === "speaking" ? "speaking" : phase === "waiting" ? "thinking"
      : phase === "listen" && (state === "listening" || Capacitor.getPlatform() === "ios") ? "listening" : "idle");
  }, [state, phase]);
  const captured = useRef("");
  useEffect(() => { if (transcript) captured.current = transcript; }, [transcript]);
  const question = (words || transcript || captured.current).trim();
  const answer = phase === "sent" && reply?.id !== previous.current ? chatTextForDisplay(reply?.text ?? "") : "";
  useEffect(() => { if (answer) void speak(answer.replace(/[*#_`]/g, "")); }, [answer, speak]);
  useEffect(() => {
    const hide = () => { if (document.hidden) close(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [close]);
  const reviewing = phase === "review" || phase === "listen";
  return <IonModal isOpen className="vita-quick" aria-label={t("Hablar con Vita")} onDidDismiss={close}>
    <section>
      <strong><IonIcon icon={answer ? volumeHighOutline : micOutline} aria-hidden="true" />
        {phase === "listen" ? t("Te escucho…") : phase === "waiting" ? t("Pensando…") : "Vita"}</strong>
      <p role="status">{answer || (phase === "failed" ? t("Vita no pudo responder") : phase === "error" || (phase === "review" && !question)
        ? t("No pude escucharte. Puedes escribir en el chat.") : question)}</p>
      {/* Misma respuesta e id que en el chat: se reporta una sola vez. */}
      {answer && reply && <VitaReportAction id={reply.id} text={answer} executionId={reply.executionId} source="text" />}
      <div>
        <IonButton fill="clear" onClick={close}>{t("Cerrar")}</IonButton>
        {reviewing && (question || phase === "listen")
          ? <IonButton disabled={!question} onClick={async () => {
              stopListening();
              setWords(question);
              setPhase("waiting");
              setPhase(await send({ text: question }) ? "sent" : "failed");
            }}>{t("Enviar")}</IonButton>
          : <IonButton onClick={() => { close(); onChat(); }}>{t("Continuar en el chat")}</IonButton>}
      </div>
    </section>
  </IonModal>;
}
