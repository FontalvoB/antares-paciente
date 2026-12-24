import { createVoiceTranscript, VoiceTranscript, type Transcript } from "./VoiceTranscript";
import { VitaActions } from "./chat/VitaActions";
import { normalizeVitaActions, type VitaAction } from "../utils/vitaActions";
import { VoiceTextPanel } from "../features/wellness/vita/VitaEntry";
import { requestVitaPanel } from "../features/wellness/vita/panel-store";
import { setVitaCallLabel } from "../features/wellness/vita/call-label";
import { setVitaCallPresence } from "../features/wellness/vita/call-presence";
import { VitaReportAction } from "../features/wellness/vita/VitaReportAction";
import { chatTextForDisplay } from "../utils/chatNutritionVisibility";
import { isVoicePlaceholder, voiceGreeting } from "../utils/voiceTranscript";
import { voiceMessage } from "../utils/voiceMessages";
import type {
  VoiceMessagePayload,
  VoiceCorrection,
} from "../utils/voiceMessages";
import type { ChatMessage } from "../types";
import { APPOINTMENTS_ENABLED } from "../utils/appointmentsVisibility";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  IonActionSheet,
  IonButton,
  IonIcon,
  IonInput,
  IonModal,
} from "@ionic/react";
import { attachOutline, call, cameraOutline, chevronBack, documentOutline, imagesOutline, mic, micOff } from "ionicons/icons";
import { CameraSource } from "@capacitor/camera";
import { captureChatImage, dataUrlToBlob } from "../services/media/camera-service";
import { VITA_FILE_ACCEPT } from "../services/chat/vita-attachments-service";
import { useVoiceCallAttachment, type VoiceCallAttachment } from "../hooks/useVoiceCallAttachment";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { createVoiceMicLevel } from "../utils/voiceMicLevel";
import { boostLevel, readAgentOutputLevel } from "../utils/agentLevel";
import { PerlaOrb } from "./brand/PerlaOrb";
import { VitaVoiceAtmosphere, VitaVoiceBubble, VitaVoiceCadence } from "./brand/VitaVoicePresence";
import { VitaPearl } from "./brand/vita-pearl/VitaPearl";
import { voicePhaseExpression } from "./brand/vita-pearl/voice-expression";
import type { VoicePhase } from "./VoiceOrb";
import { useMotionPrefs } from "../hooks/useMotionPrefs";
import { useVitaVoiceEnergy } from "../hooks/useVitaVoiceEnergy";
import { useApp } from "../context/AppContext";
import { useVitaSos } from "./chat/useVitaSos";
import { isSosUtterance } from "../features/wellness/sos/sos-store";
import { useI18n, useT } from "../i18n/I18nContext";
import { useSpeechAssistant } from "../hooks/useSpeechAssistant";
import {
  consentFailure,
  isLegalConsentError,
  legalConsentMessage,
  onLegalConsentChange,
  requireLegalConsent,
  verifyLegalConsent,
} from "../utils/legalConsents";
import { getAccessToken } from "../utils/authApi";
import { sessionUserId } from "../utils/sessionIdentity";
import {
  requestVoiceSession,
  revokeVoiceSession,
  voiceCloseCause,
  type VoiceCloseCause,
  voiceSessionStartOptions,
  linkedVoiceSessionId,
  VoiceQuotaExceededError,
  VoiceSessionContractError,
  type VoiceSession,
  toolCancelAppointment,
  toolGetAvailabilitySlots,
  toolGetMyRequests,
  toolGetUpcomingAppointments,
  toolListProfessionals,
  toolListSpecialties,
  toolRequestAppointment,
  toolRescheduleAppointment,
} from "../utils/voiceApi";
import { buildVitaModuleContext, VITA_MODULES } from "../features/wellness/vita/context";
import { setVitaVoiceOrigin, clearVitaVoiceOrigin, readVitaVoiceOrigin, sendVitaVoiceTurn } from "../services/chat/vita-origin";
import { VoiceQuotaNotice } from "./VoiceQuotaNotice";
import "./vita-voice-presence.css";
import { PilotHost, type PilotSession } from "../features/wellness/vita/PilotHost";
import { explicitSos } from "../features/wellness/vita/spokenDecision";
import { sessionVocabulary } from "../features/wellness/vita/sessionVocabulary";

/**
 * Agente de voz — integración ElevenLabs (change integración-elevenlabs).
 *
 * Dos motores, una misma cápsula visual:
 *  1. `eleven` — sesión del SDK oficial (`@elevenlabs/react`) con signed URL
 *     emitido por el backend (la API key jamás llega al cliente). Las client
 *     tools de negocio las ejecuta el dispositivo con el JWT del paciente
 *     contra endpoints reales (`utils/voiceApi.ts`); identidad a prueba de
 *     suplantación (ElevenLabs nunca define quién es el paciente).
 *  2. `webspeech` — fallback MVP (change agente-asistente-citas D4): Web
 *     Speech API del WebView + chat IA. Se activa si el backend no tiene voz
 *     configurada o ElevenLabs no arranca; requiere una elección explícita
 *     y autorizaciones vigentes de voz y chat antes de arrancar.
 *
 * Sin mensajes técnicos al paciente: los fallos se traducen a frases
 * amigables y opciones claras (reintentar / chat de texto).
 */

type VoiceMode = "idle" | "eleven" | "fallback-choice" | "quota-exceeded" | "webspeech";
interface ActiveVoiceSession {
  transcript: Transcript;
  generation: number;
  id: string;
  threadId: string;
  owner: string | null;
  accessToken: string | null;
  serverSession?: VoiceSession;
  boundSessionId?: string;
  revoked?: boolean;
  closeCause?: VoiceCloseCause;
  controller: AbortController;
  messages: Map<string, ChatMessage>;
  greeted?: "es" | "en";
  answered?: boolean;
}

interface VoiceReply {
  text: string;
  executionId?: string | null;
}

/** Props de la cápsula visual compartida por ambos motores. */
interface VoiceShellProps {
  active: boolean;
  micLevel: ReturnType<typeof createVoiceMicLevel>;
  getOutputVolume?: () => number;
  getInputVolume?: () => number;
  phase: VoicePhase;
  statusLabel: string;
  transcriptLine: string;
  transcript?: Transcript;
  /** Última respuesta de Vita, aunque su línea ya no esté en pantalla. */
  lastReply: VoiceReply | null;
  actions?: VitaAction[];
  muted: boolean;
  onToggleMute: () => void;
  onHangUp: () => void;
  onSendText?: (text: string) => void;
  /** Adjuntar un archivo en la llamada; sin él no se muestra el clip. */
  attachment?: VoiceCallAttachment;
  elevenPresence?: boolean;
  compact?: boolean;
}

/** Cápsula visual única: pantalla de llamada inmersiva (estilo llamada de
 * WhatsApp/ChatGPT). Orb reactivo a la fase, estado con punto pulsante,
 * transcripción en tarjeta glass y controles circulares grandes (mute +
 * colgar) con regreso claro al chat de texto. Solo presentación. */
// El reloj solo existe en la llamada minimizada. Cada segundo cambia el
// texto del contador sin reconciliar la escena, los controles ni el SDK.
function CallClock({ start }: { start: number | null }) {
  const [seconds, setSeconds] = useState(() => start ? Math.floor((Date.now() - start) / 1000) : 0);
  useEffect(() => {
    const origin = start ?? Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - origin) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  return <>{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</>;
}

function VoiceShell({
  active,
  micLevel,
  getOutputVolume,
  getInputVolume,
  phase,
  statusLabel,
  transcriptLine,
  transcript,
  lastReply,
  actions,
  muted,
  onToggleMute,
  onHangUp,
  onSendText,
  attachment,
  compact = false,
  elevenPresence = false,
}: VoiceShellProps) {
  const t = useT();
  const { lang } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const [attachSheet, setAttachSheet] = useState(false);
  const attachPhoto = (source: CameraSource) => void attachment?.share(async () => {
    const photo = await captureChatImage(source, lang);
    if (!photo) return null;
    const extension = photo.mimeType === "image/png" ? "png" : "jpg";
    return new File([dataUrlToBlob(photo.dataUrl)], `${t("Foto adjunta")}.${extension}`, { type: photo.mimeType });
  });
  const attachStatus = attachment?.status === "uploading" ? t("Subiendo tu archivo…")
    : attachment?.status === "reading" ? t("Vita está leyendo tu archivo…") : "";
  const { voiceOpen, voiceMinimized, minimizeVoice, openVoice, closeVoice } =
    useApp();
  const dismissingToMinimize = useRef(false);
  const [modalClosing, setModalClosing] = useState(false);
  const [text, setText] = useState("");
  const scene = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const { reducedMotion, reducedTransparency } = useMotionPrefs();
  const inBackground = voiceOpen && voiceMinimized;
  const vitaSpeaking = elevenPresence && active && phase === "speaking";
  const vitaListening = elevenPresence && active && inBackground && phase === "listening" && !muted;
  const readTurnLevel = useCallback(() =>
    vitaSpeaking ? getOutputVolume?.() ?? 0 : boostLevel((getInputVolume ?? micLevel.getVolume)()),
  [vitaSpeaking, getOutputVolume, getInputVolume, micLevel]);
  useVitaVoiceEnergy(inBackground ? pill : scene, !reducedMotion && (vitaSpeaking || vitaListening), readTurnLevel, inBackground);
  // Lectores de la Perla Viva: la voz del paciente solo con micrófono abierto;
  // la de Vita siempre que hable. La Perla los lee solo en su cuadro animado.
  const readPearlInput = useCallback(() => boostLevel((getInputVolume ?? micLevel.getVolume)()),
    [getInputVolume, micLevel]);
  // AWA-216: la Perla saluda al abrir la llamada, una sola vez por llamada.
  // Se reclama cuando el lienzo queda vivo (el modal monta su contenido tarde);
  // al restaurar desde minimizado ya no hay saludo.
  const callGreeted = useRef(false);
  const claimGreeting = useCallback(() => {
    if (callGreeted.current) return false;
    callGreeted.current = true;
    return true;
  }, []);
  useEffect(() => {
    if (!voiceOpen) callGreeted.current = false;
  }, [voiceOpen]);
  useEffect(() => {
    micLevel.setMuted(muted);
  }, [micLevel, muted]);
  useEffect(() => {
    setVitaCallLabel(voiceOpen ? statusLabel : "");
    return () => setVitaCallLabel("");
  }, [voiceOpen, statusLabel]);
  // La llamada en segundo plano empuja la app hacia abajo (como WhatsApp) en
  // vez de flotar encima del contenido: se marca en <html> mientras dura.
  useEffect(() => {
    if (!inBackground) return;
    const root = document.documentElement;
    root.classList.add("vita-call-active");
    root.classList.toggle("vita-call-speaking", vitaSpeaking);
    return () => root.classList.remove("vita-call-active", "vita-call-speaking");
  }, [inBackground, vitaSpeaking]);
  useEffect(() => {
    if (!inBackground || !elevenPresence) return;
    const root = document.documentElement;
    root.dataset.vitaMinimizedPhase = phase;
    if (reducedMotion) root.dataset.vitaMinimizedMotion = "reduced";
    return () => {
      delete root.dataset.vitaMinimizedPhase;
      delete root.dataset.vitaMinimizedMotion;
    };
  }, [inBackground, elevenPresence, phase, reducedMotion]);
  // AWA-216: la Perla de Inicio sigue la fase real solo con la llamada
  // minimizada; al restaurar o colgar vuelve a reposar.
  useEffect(() => {
    if (!inBackground || !elevenPresence) return;
    setVitaCallPresence({ phase, muted });
    return () => setVitaCallPresence(null);
  }, [inBackground, elevenPresence, phase, muted]);
  // Cronómetro de la llamada: arranca al abrir la voz y sobrevive a minimizar.
  const callStart = useRef<number | null>(null);
  useEffect(() => {
    if (!voiceOpen) callStart.current = null;
    else callStart.current ??= Date.now();
  }, [voiceOpen]);
  const orbClass = `voice-orb vc-orb is-${phase}`;
  const submitText = (event: React.FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || !onSendText) return;
    onSendText(message);
    setText("");
  };
  return (
    <>
      <IonModal
        isOpen={voiceOpen && !voiceMinimized}
        className={compact ? "voice-modal vc-hands-free" : "voice-modal"}
        {...(compact ? { breakpoints: [0, 1], initialBreakpoint: 1, handle: true } : {})}
        onDidDismiss={() => {
          setModalClosing(false);
          if (dismissingToMinimize.current || voiceMinimized) {
            dismissingToMinimize.current = false;
            return;
          }
          if (compact && voiceOpen) onHangUp();
          else closeVoice();
        }}
      >
        <div ref={scene} className={`overlay overlay-voice${elevenPresence ? " vc-vita-scene" : ""}`}
          data-voice-phase={phase} data-reduced-motion={reducedMotion || undefined} data-solid-surfaces={reducedTransparency || undefined}>
          {elevenPresence && <VitaVoiceAtmosphere />}
          <div className="vc-shell">
            <div className="vc-header">
              <IonButton
                fill="clear"
                className="vc-back"
                aria-label={t("Minimizar asistente de voz")}
                onClick={() => {
                  dismissingToMinimize.current = true;
                  setModalClosing(true);
                  minimizeVoice();
                }}
              >
                <IonIcon icon={chevronBack} />
              </IonButton>
              <span className="vc-brand">
                {elevenPresence ? "Vita" : "Vita by Antares"}<span>{t("Asistente de voz")}</span>
              </span>
            </div>
            <div className="vc-center">
              <div className={orbClass} aria-hidden={compact ? undefined : true}>
                {compact && <IonButton fill="clear" className="vc-touch-end"
                  aria-label={t("Toca a Vita para colgar")} onClick={onHangUp} />}
                {elevenPresence ? <VitaVoiceBubble
                  phase={phase}
                  muted={muted}
                  reducedMotion={reducedMotion}
                  readInputLevel={readPearlInput}
                  readOutputLevel={getOutputVolume}
                  claimGreeting={claimGreeting}
                /> : active && <VitaPearl
                  // AWA-216: la voz del dispositivo también muestra la Perla
                  // Viva; sin escena nocturna, siempre en tono claro.
                  variant="voice"
                  expression={voicePhaseExpression(phase, muted)}
                  tone="light"
                  reducedMotion={reducedMotion}
                  readInputLevel={muted ? undefined : readPearlInput}
                  readOutputLevel={getOutputVolume}
                  claimGreeting={claimGreeting}
                  fallback={<VitaVoiceBubble compact />}
                />}
              </div>
              <div className={`vc-status is-${phase}`} aria-live="polite">
                {vitaSpeaking && <VitaVoiceCadence />}
                {/* Clave por fase: el cambio de estado entra con un fundido breve. */}
                <span key={phase} className="vc-status-text">
                  {statusLabel}
                </span>
              </div>
              <VoiceTranscript stream={transcript} line={transcriptLine} placeholder={t("Estoy aquí para acompañarte.")} />
              {lastReply && <VitaReportAction text={chatTextForDisplay(lastReply.text)} executionId={lastReply.executionId} source="voice" last />}
            </div>
            {actions?.length ? (
              <div className="vc-actions">
                <VitaActions actions={actions} onNavigate={minimizeVoice} channel="voice" />
              </div>
            ) : null}
            {attachment && (attachStatus || attachment.error) && (
              <p className={`vc-attach-status${attachment.error && !attachStatus ? " is-error" : ""}`}
                role={attachment.error && !attachStatus ? "alert" : "status"}>
                <IonIcon icon={attachOutline} aria-hidden="true" />
                {attachStatus || attachment.error}
              </p>
            )}
            <form className="vc-controls" onSubmit={submitText}>
              {attachment && (
                <>
                  <input ref={fileInput} type="file" accept={VITA_FILE_ACCEPT} hidden
                    aria-label={t("Archivo para Vita")}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void attachment.share(() => file);
                    }} />
                  <IonButton fill="clear" className="vc-attach" aria-label={t("Compartir un archivo con Vita")}
                    disabled={attachment.busy} onClick={() => setAttachSheet(true)}>
                    <IonIcon slot="icon-only" icon={attachOutline} aria-hidden="true" />
                  </IonButton>
                </>
              )}
              <IonInput
                className="vc-input"
                value={text}
                disabled={!onSendText}
                onIonInput={(event) => setText(event.detail.value ?? "")}
                placeholder={t("Escribe un mensaje…")}
                aria-label={t("Escribe un mensaje…")}
                enterkeyhint="send"
              />
              <IonButton
                className="bt vc-btn vc-mute"
                aria-pressed={muted}
                aria-label={
                  muted ? t("Activar micrófono") : t("Silenciar micrófono")
                }
                onClick={onToggleMute}
              >
                <IonIcon icon={muted ? micOff : mic} />
              </IonButton>
              <IonButton
                className="bt vc-btn vc-hang"
                aria-label={t("Colgar")}
                onClick={onHangUp}
              >
                <IonIcon icon={call} />
              </IonButton>
            </form>
            {attachment && (
              <IonActionSheet
                isOpen={attachSheet}
                header={t("Compartir con Vita")}
                onDidDismiss={() => setAttachSheet(false)}
                buttons={[
                  { text: t("Tomar foto"), icon: cameraOutline, handler: () => attachPhoto(CameraSource.Camera) },
                  { text: t("Fotos"), icon: imagesOutline, handler: () => attachPhoto(CameraSource.Photos) },
                  { text: t("Archivo"), icon: documentOutline, handler: () => fileInput.current?.click() },
                  { text: t("Cancelar"), role: "cancel" },
                ]}
              />
            )}
          </div>
        </div>
      </IonModal>
      {inBackground && (
        <div
          ref={pill}
          className={`vita-call-pill is-${phase}${muted ? " is-muted" : ""}${elevenPresence ? " vcp-vita-presence" : ""}`}
          data-voice-phase={phase}
          data-reduced-motion={reducedMotion || undefined}
          role="region"
          aria-label={t("Llamada con Vita")}
        >
          <button
            type="button"
            className="vcp-main"
            disabled={modalClosing}
            onClick={openVoice}
            aria-label={t("Restaurar llamada")}
          >
            <span className="vcp-avatar" aria-hidden="true">
              {elevenPresence ? <VitaVoiceBubble compact /> : <PerlaOrb
                size="xs"
                expressive
                state={muted || phase === "unavailable" ? "muted" : phase}
                level={muted ? undefined : phase === "speaking" ? getOutputVolume : phase === "listening" ? getInputVolume ?? micLevel.getVolume : undefined}
              />}
            </span>
            <span className="vcp-text">
              <span className="vcp-title">{t("Llamada con Vita")}</span>
              <span className="vcp-sub">
                <span className="vcp-status">
                  {muted && !vitaSpeaking ? t("Micrófono silenciado") : statusLabel}
                </span>
                <span
                  className="vcp-time"
                  role="timer"
                  aria-label={t("Duración de la llamada")}
                >
                  <CallClock start={callStart.current} />
                </span>
              </span>
            </span>
            <svg className="vcp-wave" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M0 18q15 -22 30 0t30 0q30 -12 60 0t60 0q15 -22 30 0t30 0q15 -22 30 0t30 0q30 -12 60 0t60 0q15 -22 30 0t30 0" />
              <path d="M0 18q20 24 40 0t40 0q20 10 40 0t40 0q20 18 40 0t40 0q20 24 40 0t40 0q20 10 40 0t40 0q20 18 40 0t40 0" />
            </svg>
          </button>
          <button
            type="button"
            className="vcp-btn vcp-mute"
            onClick={onToggleMute}
            aria-label={
              muted ? t("Activar micrófono") : t("Silenciar micrófono")
            }
            aria-pressed={muted}
          >
            <IonIcon icon={muted ? micOff : mic} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vcp-btn vcp-hang"
            onClick={onHangUp}
            aria-label={t("Colgar")}
          >
            <IonIcon icon={call} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}

export function VoiceOverlay() {
  const {
    screen,
    openVoice,
    voiceMinimized,
    voiceOpen,
    closeVoice,
    showToast,
    sendVoiceMessage,
    upsertVoiceMessage,
    markVoiceSessionClosed,
    registerVoiceSession,
    refreshChatHistory,
    registerVoiceStop,
    threadId,
  } = useApp();
  const { t, lang } = useI18n();
  // R12. El gesto lo gestiona el shell. La credencial, el audio y el cierre
  // pertenecen a la misma sesión que la llamada iniciada desde el chat.
  const [compact, setCompact] = useState(false);
  const opening = useRef(false);
  const receive = useRef<(event: Event) => void>(() => {});
  receive.current = event => {
    if (event.defaultPrevented || !event.cancelable) return;
    const request = (event as CustomEvent).detail;
    if (request?.mode !== "voice" || request.autoStart !== true) return;
    const source = VITA_MODULES.find(module => module === request.context?.source);
    if (!source || typeof request.context.screen !== "string" || request.context.screen !== screen) return;
    event.preventDefault();
    if (opening.current) return;
    if (voiceOpen) {
      if (voiceMinimized) openVoice();
      else if (compact) closeVoice();
      return;
    }
    opening.current = true;
    setVitaVoiceOrigin(buildVitaModuleContext(source));
    setCompact(true);
    openVoice();
  };
  useLayoutEffect(() => {
    const listener = (event: Event) => receive.current(event);
    window.addEventListener("vita:open", listener);
    return () => {
      window.removeEventListener("vita:open", listener);
      clearVitaVoiceOrigin();
    };
  }, []);
  useEffect(() => {
    if (!voiceOpen) {
      opening.current = false;
      setCompact(false);
      clearVitaVoiceOrigin();
      return;
    }
    const id = window.setTimeout(() => { opening.current = false; }, 330);
    return () => window.clearTimeout(id);
  }, [voiceOpen]);
  const micLevel = useMemo(() => createVoiceMicLevel(), []);
  useEffect(() => {
    if (!voiceOpen) return;
    return () => micLevel.release();
  }, [voiceOpen, micLevel]);
  const [mode, setMode] = useState<VoiceMode>("idle");
  const [pilot, setPilot] = useState<PilotSession>();
  const currentPilot = useRef<PilotSession | undefined>(undefined);
  currentPilot.current = pilot;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const openRef = useRef(voiceOpen);
  openRef.current = voiceOpen;
  const voiceGeneration = useRef(0);
  const activeSession = useRef<ActiveVoiceSession | null>(null);
  const sdkStop = useRef<(() => Promise<void>) | null>(null);
  const voiceClosing = useRef<Promise<boolean>>(Promise.resolve(true));
  const failedRevocation = useRef<ActiveVoiceSession | null>(null);
  const consentRequest = useRef<AbortController | null>(null);
  const closeSessionRef = useRef({
    markVoiceSessionClosed,
    refreshChatHistory,
  });
  closeSessionRef.current = { markVoiceSessionClosed, refreshChatHistory };
  const invalidateSession = useCallback(() => {
    setPilot(undefined);
    voiceGeneration.current += 1;
    const session = activeSession.current;
    session?.transcript.end();
    session?.controller.abort();
    if (session?.serverSession?.sessionId && !session.revoked) {
      session.revoked = true;
      if (session.boundSessionId)
        closeSessionRef.current.markVoiceSessionClosed?.(
          session.boundSessionId,
          session.threadId,
        );
      const previousClose = voiceClosing.current;
      voiceClosing.current = revokeVoiceSession(
        session.serverSession.sessionId,
        session.accessToken,
        session.closeCause,
      ).then(async (closed) => {
        await previousClose;
        failedRevocation.current = closed ? null : session;
        // El servidor puede importar el transcript ligado al cerrar legacy. Leer
        // despues del DELETE, sin texto bot del cliente ni credenciales nuevas.
        if (
          closed &&
          session.boundSessionId &&
          session.owner === sessionUserId(getAccessToken())
        ) {
          closeSessionRef.current.refreshChatHistory?.(session.threadId);
        }
        return closed;
      });
    }
    activeSession.current = null;
    consentRequest.current?.abort();
  }, []);
  useEffect(() => () => invalidateSession(), [invalidateSession]);
  const assertSession = useCallback(
    (session: ActiveVoiceSession | null, requireSdk = false) => {
      if (
        !session ||
        !openRef.current ||
        activeSession.current !== session ||
        voiceGeneration.current !== session.generation ||
        session.controller.signal.aborted ||
        session.owner !== sessionUserId(getAccessToken()) ||
        (requireSdk && modeRef.current !== "eleven")
      ) {
        throw consentFailure("CONSENT_CANCELLED");
      }
    },
    [],
  );
  const speechActive = useRef(false);
  speechActive.current = voiceOpen && mode === "webspeech";
  // Estado del turno en curso en modo ElevenLabs.
  const [thinking, setThinking] = useState(false);
  const [userLine, setUserLine] = useState("");
  /** Turnos de voz que ya abrieron el SOS (las revisiones no lo repiten). */
  const reviewSos = useVitaSos();
  const sosVoiceTurns = useRef(new Set<string>());
  const [actions, setActions] = useState<VitaAction[]>([]);
  const [botLine, setBotLine] = useState("");
  // A diferencia de `botLine`, sobrevive a una interrupción para poder reportarla.
  const [lastReply, setLastReply] = useState<VoiceReply | null>(null);

  const wasConnectedRef = useRef(false);

  // ── Fallback Web Speech (misma lógica del MVP D4) ──────────────────────────
  const assistantBusyRef = useRef(false);
  const assistant = useSpeechAssistant({
    // STT/TTS siguen al selector de idioma de la app (cambio en caliente
    // soportado: el recognizer se relanza con el locale nuevo).
    lang,
    onFinalTranscript: (text) => {
      // KAN-137: el SOS por voz no depende de la IA ni bloquea el turno.
      if (isSosUtterance(text)) reviewSos();
      if (assistantBusyRef.current || !speechActive.current) return;
      assistantBusyRef.current = true;
      assistant.setProcessing();
      void (async () => {
        try {
          // KAN-167: si la voz se abrió desde Vita, el turno va por el mismo
          // servicio de chat sin hilo ni usuario del cliente y con el módulo.
          const origin = readVitaVoiceOrigin();
          const botMessage = origin
            ? await sendVitaVoiceTurn(text, lang, origin)
            : await sendVoiceMessage(text);
          if (!speechActive.current) return;
          if (!botMessage) {
            speechActive.current = false;
            assistant.teardown();
            micLevel.release();
            closeVoice();
            return;
          }
          await verifyLegalConsent("voice", lang);
          if (!speechActive.current) return;
          setActions(normalizeVitaActions(botMessage.actions));
          const answer = botMessage?.text ?? "";
          if (answer) {
            setBotLine(answer);
            // El aviso de indisponibilidad es texto de la app, no una respuesta de Vita.
            if (!("kind" in botMessage && botMessage.kind === "service-error"))
              setLastReply({ text: answer, executionId: botMessage.executionId });
            await assistant.speak(answer);
          } else {
            setBotLine(t("No pude escuchar bien. Inténtalo de nuevo."));
            await assistant.speak(
              t("No pude escuchar bien. Inténtalo de nuevo."),
            );
          }
        } catch (error) {
          speechActive.current = false;
          assistant.teardown();
          micLevel.release();
          closeVoice();
          showToast(
            t(
              isLegalConsentError(error)
                ? legalConsentMessage(error)
                : "Hubo un problema con el asistente. Inténtalo de nuevo.",
            ),
            "err",
          );
        } finally {
          assistantBusyRef.current = false;
          // Fin del turno: vuelve a escuchar (modo voz conversacional).
          if (speechActive.current) assistant.startListening();
        }
      })();
    },
    onError: () => {
      showToast(t("La voz no está disponible en este momento."), "err");
    },
  });

  // ── Client tools (FASE 7/8): ejecutadas por el dispositivo con el JWT ─────
  const clientTools = useMemo(() => {
    const session = mode === "eleven" ? activeSession.current : null;
    // Marca "pensando" mientras el dispositivo ejecuta la tool real.
    const withThinking =
      (
        fn: (
          params: Record<string, unknown>,
          assertActive: () => void,
        ) => Promise<string>,
      ) =>
      async (params: Record<string, unknown>) => {
        const assertActive = () => assertSession(session, true);
        assertActive();
        if (!APPOINTMENTS_ENABLED)
          return JSON.stringify({
            error: "La función de citas no está disponible.",
          });
        setThinking(true);
        try {
          assertActive();
          await verifyLegalConsent("voice", lang, session!.controller.signal);
          assertActive();
          const result = await fn(params, assertActive);
          assertActive();
          await verifyLegalConsent("voice", lang, session!.controller.signal);
          assertActive();
          return result;
        } catch (error) {
          if (isLegalConsentError(error) && activeSession.current === session) {
            invalidateSession();
            micLevel.release();
            closeVoice();
          }
          throw error;
        } finally {
          if (activeSession.current === session) setThinking(false);
        }
      };
    return {
      ...(import.meta.env.VITE_VITA_PILOT_ENABLED === "true" ? {
        vita_ui: async (input: Record<string, unknown>) => {
          const current = currentPilot.current;
          if (!session || session !== activeSession.current || current?.signal !== session.controller.signal ||
              !current.loop) return JSON.stringify({status:"inactive"});
          assertSession(session, true);
          await verifyLegalConsent("voice", lang, session.controller.signal);
          assertSession(session, true);
          const result = await current.loop.invoke(input);
          assertSession(session, true);
          return JSON.stringify(result);
        },
      } : {}),
      get_my_upcoming_appointments: withThinking(() =>
        toolGetUpcomingAppointments(),
      ),
      get_my_requests: withThinking(() => toolGetMyRequests()),
      list_specialties: withThinking(() => toolListSpecialties()),
      list_professionals: withThinking(() => toolListProfessionals()),
      get_availability_slots: withThinking((params, assertActive) =>
        toolGetAvailabilitySlots(
          params as {
            date: string;
            specialty_id?: string;
            professional_id?: string;
          },
          assertActive,
        ),
      ),
      request_appointment: withThinking((params, assertActive) =>
        toolRequestAppointment(
          params as {
            specialty_id: string;
            reason: string;
            professional_id?: string;
            preferred_start?: string;
          },
          assertActive,
        ),
      ),
      reschedule_appointment: withThinking((params) =>
        toolRescheduleAppointment(
          params as {
            appointment_id: string;
            new_start: string;
            reason?: string;
          },
        ),
      ),
      cancel_appointment: withThinking((params) =>
        toolCancelAppointment(
          params as { appointment_id: string; reason: string },
        ),
      ),
    };
  }, [lang, mode, micLevel, closeVoice, assertSession, invalidateSession]);

  // Cada callback queda vinculado al objeto de su sesion: los tardios no
  // pueden tomar prestada la cuenta o la conexion siguiente.
  const sdkSession = mode === "eleven" ? activeSession.current : null;
  const handleVoiceMessage = (payload: VoiceMessagePayload) => {
    try {
      assertSession(sdkSession, true);
    } catch {
      return;
    }
    const message = voiceMessage(sdkSession!.id, sdkSession!.threadId, payload);
    if (!message) return;
    if (sdkSession?.boundSessionId) {
      message.voiceSessionId = sdkSession.boundSessionId;
      message.voiceRuntime = sdkSession.serverSession?.runtimeMode ?? "legacy";
    }
    const previous = sdkSession!.messages.get(message.id);
    if (
      previous &&
      (previous.revision ?? 0) > 0 &&
      (previous.providerEventId ?? -1) >= payload.event_id
    )
      return;
    if (previous?.delivery === "interrupted") message.delivery = "interrupted";
    sdkSession!.messages.set(message.id, message);
    upsertVoiceMessage(message);
    if (message.role === "user") {
      if (pilot) {
        if (!pilot.heard) {
          pilot.requestedSos = explicitSos(message.text);
          pilot.loop?.begin(message.id);
        }
        pilot.heard?.(message.id, message.text);
        pilot.lastUtterance = message.id;
      }
      if (pilot && /^(no|para|cancela|detente|stop|cancel)[.!]?$/i.test(message.text.trim())) pilot.stop();
      sdkSession!.transcript.userTurn();
      setThinking(true);
      setUserLine(message.text);
      // KAN-137: "SOS" o ayuda urgente por voz abre el SOS sin cortar la sesión.
      if (!sosVoiceTurns.current.has(message.id) && isSosUtterance(message.text)) {
        sosVoiceTurns.current.add(message.id);
        reviewSos();
      }
    }
    else {
      const greeting = voiceGreeting(message);
      if (isVoicePlaceholder(message.text) ||
          (greeting && (greeting !== lang || sdkSession!.greeted === lang || sdkSession!.answered))) return;
      if (greeting) sdkSession!.greeted = greeting;
      else sdkSession!.answered = true;
      sdkSession!.transcript.end();
      setThinking(false);
      setUserLine("");
      setBotLine(message.text);
      setLastReply({ text: message.text });
      pilot?.checkReceipt();
      setActions(normalizeVitaActions("actions" in payload ? payload.actions : undefined));
    }
  };
  const correctVoiceMessage = (correction: VoiceCorrection) => {
    try {
      assertSession(sdkSession, true);
    } catch {
      return;
    }
    const message = voiceMessage(sdkSession!.id, sdkSession!.threadId, {
      message: correction.corrected_agent_response,
      event_id: correction.event_id,
      response_id: correction.response_id,
      role: "agent",
      source: "ai",
    });
    if (!message) return;
    if (sdkSession?.boundSessionId) {
      message.voiceSessionId = sdkSession.boundSessionId;
      message.voiceRuntime = sdkSession.serverSession?.runtimeMode ?? "legacy";
    }
    const corrected = {
      ...message,
      delivery: "interrupted" as const,
      revision: (sdkSession!.messages.get(message.id)?.revision ?? 0) + 1,
    };
    sdkSession!.messages.set(message.id, corrected);
    upsertVoiceMessage(corrected);
    sdkSession!.transcript.end();
    setThinking(false);
    if (!voiceGreeting(corrected)) {
      setBotLine(corrected.text);
      setLastReply({ text: corrected.text });
    }
  };
  const interruptVoiceMessage = () => {
    try {
      assertSession(sdkSession, true);
    } catch {
      return;
    }
    // Responder «sí» mientras Vita pregunta también interrumpe: la tarjeta sigue esperando.
    if (!pilot?.heard && !pilot?.reviewing) pilot?.stop();
    sdkSession!.transcript.end();
    setThinking(false);
    setBotLine("");
    const last = [...sdkSession!.messages.values()]
      .reverse()
      .find((message) => message.role === "bot");
    if (last) {
      const interrupted = { ...last, delivery: "interrupted" as const };
      sdkSession!.messages.set(last.id, interrupted);
      upsertVoiceMessage(interrupted);
    }
  };

  const onDisconnect = useCallback((details?: Parameters<typeof voiceCloseCause>[0]) => {
    try {
      assertSession(sdkSession, true);
    } catch {
      return;
    }
    // El cierre del servidor viaja con el motivo para poder explicar un corte.
    if (sdkSession) sdkSession.closeCause ??= voiceCloseCause(details);
    if (!wasConnectedRef.current) return;
    wasConnectedRef.current = false;
    // Corte inesperado del agente: cierre amigable (el paciente puede reabrir).
    showToast(t("Se perdió la conexión con el asistente."), "err");
    closeVoice();
  }, [closeVoice, showToast, t, sdkSession, assertSession]);

  const onError = useCallback(() => {
    try {
      assertSession(sdkSession, true);
    } catch {
      return;
    }
    showToast(
      t("No pudimos conectar con el asistente. Intenta nuevamente."),
      "err",
    );
  }, [showToast, t, sdkSession, assertSession]);

  // ── Ciclo de vida del overlay ──────────────────────────────────────────────
  useEffect(() => {
    if (!voiceOpen) {
      invalidateSession();
      assistant.cancelSpeech();
      assistant.teardown();
      wasConnectedRef.current = false;
      setMode("idle");
      setThinking(false);
      setUserLine("");
      setActions([]);
      setBotLine("");
      setLastReply(null);
      return;
    }
    if (mode === "idle") {
      let cancelled = false;
      const controller = new AbortController();
      consentRequest.current = controller;
      const session: ActiveVoiceSession = {
        id: crypto.randomUUID(),
        threadId,
        transcript: createVoiceTranscript(),
        messages: new Map(),
        generation: ++voiceGeneration.current,
        accessToken: getAccessToken(),
        owner: sessionUserId(getAccessToken()),
        controller,
      };
      activeSession.current = session;
      void requireLegalConsent("voice", lang, controller.signal)
        .then(() => {
          if (!cancelled) {
            assertSession(session);
            setMode("eleven");
          }
        })
        .catch((error) => {
          if (!cancelled) {
            showToast(t(legalConsentMessage(error)), "warn");
            closeVoice();
          }
        });
      return () => {
        cancelled = true;
        if (activeSession.current === session) invalidateSession();
        controller.abort();
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOpen]);

  useEffect(() => {
    if (!voiceOpen) return;
    const stop = () => {
      invalidateSession();
      speechActive.current = false;
      assistant.cancelSpeech();
      assistant.teardown();
      micLevel.release();
      setMode("idle");
      closeVoice();
    };
    const unsubscribe = onLegalConsentChange((scope) => {
      if (scope === null || scope === "voice" || scope === "chat") stop();
    });
    const check = () => {
      if (mode !== "eleven" && mode !== "webspeech") return;
      void Promise.all([
        verifyLegalConsent("voice", lang),
        ...(mode === "webspeech" ? [verifyLegalConsent("chat", lang)] : []),
      ]).catch(() => {
        stop();
        showToast(
          t(
            "La autorización cambió o no pudo comprobarse. La sesión de voz se cerró.",
          ),
          "warn",
        );
      });
    };
    const timer = window.setInterval(check, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // La sesión se cierra al retirar una autorización, incluso desde otra entrada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOpen, mode, lang]);

  // Fallback Web Speech: arranca la escucha al activarse.
  useEffect(() => {
    if (voiceOpen && mode === "webspeech" && assistant.supported) {
      assistant.startListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOpen, mode, assistant.supported]);

  useEffect(() => {
    const session = activeSession.current;
    if (session && session.threadId !== threadId) {
      invalidateSession();
      setMode("idle");
      closeVoice();
    }
  }, [threadId, invalidateSession, closeVoice]);

  const [showTextPanel, setShowTextPanel] = useState(false);
  useEffect(() => { setShowTextPanel(false); }, [screen, threadId]);
  useEffect(() => { if (voiceOpen) setShowTextPanel(false); }, [voiceOpen]);
  const switchToChat = () => {
    closeVoice();
    if (!requestVitaPanel()) setShowTextPanel(true);
  };
  const hangUp = () => {
    invalidateSession();
    speechActive.current = false;
    micLevel.release();
    if (mode === "webspeech") {
      assistant.cancelSpeech();
      assistant.teardown();
    }
    setMode("idle");
    closeVoice();
    showToast(t("Llamada de voz finalizada"), "ok");
  };
  const stopForHistory = useRef<() => Promise<void>>(async () => {});
  stopForHistory.current = async () => {
    // Cortar callbacks antes de esperar SDK/red; no importar texto durante DELETE.
    invalidateSession();
    speechActive.current = false;
    openRef.current = false;
    assistant.cancelSpeech();
    assistant.teardown();
    micLevel.release();
    await sdkStop.current?.();
    let closed = await voiceClosing.current;
    const failed = failedRevocation.current;
    if (!closed && failed?.serverSession?.sessionId) {
      closed = await revokeVoiceSession(
        failed.serverSession.sessionId,
        failed.accessToken,
        failed.closeCause,
      );
      voiceClosing.current = Promise.resolve(closed);
      if (closed) failedRevocation.current = null;
    }
    setMode("idle");
    closeVoice();
    if (!closed) throw new Error("Voice revocation was not confirmed");
  };
  useLayoutEffect(
    () => registerVoiceStop?.(() => stopForHistory.current()),
    [registerVoiceStop],
  );
  if (!voiceOpen && showTextPanel) {
    return <VoiceTextPanel onDismiss={() => setShowTextPanel(false)} />;
  }
  if (assistant.supported === false && mode === "webspeech") {
    // Fallback D4: WebView sin Web Speech API y ElevenLabs no disponible.
    return (
      <IonModal
        isOpen={voiceOpen}
        onDidDismiss={closeVoice}
        className="voice-modal"
      >
        <div className="overlay overlay-voice">
          <div className="voice-orb vc-orb is-unavailable" aria-hidden="true">
            <PerlaOrb className="voice-orb-visual" size="xl" state="muted" />
          </div>
          <div className="display vc-title">
            {t("Voz no disponible en este dispositivo")}
          </div>
          <div className="vc-sub vc-sub-wide">
            {t(
              "Tu navegador o WebView no soporta reconocimiento de voz. Usa el chat de texto: el asistente responde igual.",
            )}
          </div>
          <IonButton
            expand="block"
            className="bt vc-use-chat"
            onClick={switchToChat}
          >
            {t("Usar chat de texto")}
          </IonButton>
        </div>
      </IonModal>
    );
  }

  return (
    <>
      {pilot && voiceOpen && mode === "eleven" && <PilotHost key={pilot.id} session={pilot} />}
      {mode === "idle" && compact && voiceOpen ? (
        <div className="vc-preparing" role="status">
          <span>{t("Vita usará el micrófono para escucharte.")}</span>
          <IonButton fill="clear" onClick={hangUp}>{t("Cancelar")}</IonButton>
        </div>
      ) : mode === "idle" ? (
        <IonModal isOpen={voiceOpen} className="voice-modal">
          <div className="overlay overlay-voice vc-checking" role="status">
            <PerlaOrb size="lg" expressive state="connecting" />
            <span className="vc-status is-connecting">{t("Comprobando autorización…")}</span>
          </div>
        </IonModal>
      ) : mode === "fallback-choice" ? (
        <IonModal
          isOpen={voiceOpen}
          onDidDismiss={closeVoice}
          className="voice-modal"
        >
          <div className="overlay overlay-voice">
            <p>
              {t(
                "La conexión de voz no está disponible. Puedes revisar la autorización para usar voz del dispositivo y chat.",
              )}
            </p>
            {assistant.supported && (
              <IonButton
                expand="block"
                className="bt bt-primary"
                onClick={() => {
                  void (async () => {
                    const signal = consentRequest.current?.signal;
                    try {
                      await requireLegalConsent("voice", lang, signal);
                      await requireLegalConsent("chat", lang, signal);
                      if (signal?.aborted) return;
                      setMode("webspeech");
                    } catch (error) {
                      if (!signal?.aborted) {
                        showToast(t(legalConsentMessage(error)), "warn");
                        hangUp();
                      }
                    }
                  })();
                }}
              >
                {t("Revisar y usar voz del dispositivo")}
              </IonButton>
            )}
            <IonButton expand="block" className="bt bt-ghost" onClick={switchToChat}>
              {t("Usar chat de texto")}
            </IonButton>
          </div>
        </IonModal>
      ) : mode === "quota-exceeded" ? (
        <VoiceQuotaNotice open={voiceOpen} onClose={closeVoice} onUseChat={switchToChat} />
      ) : mode === "eleven" ? (
        <ConversationProvider
          clientTools={clientTools}
          onMessage={handleVoiceMessage}
          onAgentChatResponsePart={part => {
            if (sdkSession && sdkSession === activeSession.current) sdkSession.transcript.text(part);
          }}
          onAudioAlignment={({ chars }) => {
            if (sdkSession && sdkSession === activeSession.current) sdkSession.transcript.audio(chars);
          }}
          onAgentResponseCorrection={correctVoiceMessage}
          onInterruption={interruptVoiceMessage}
          onConnect={() => {
            try {
              assertSession(sdkSession, true);
              wasConnectedRef.current = true;
            } catch {
              /* sesion anterior */
            }
          }}
          onDisconnect={onDisconnect}
          onError={onError}
        >
          <ElevenVoiceBody
            transcript={sdkSession?.transcript}
            compact={compact}
            onStopReady={(stop) => {
              sdkStop.current = stop;
            }}
            micLevel={micLevel}
            active={voiceOpen}
            threadId={sdkSession?.threadId ?? threadId}
            signal={sdkSession?.controller.signal}
            onServerSession={(session) => {
              if (!sdkSession) return;
              sdkSession.serverSession = session;
              if (activeSession.current === sdkSession) {
                try {
                  voiceSessionStartOptions(session, sdkSession.threadId, lang);
                  sdkSession.boundSessionId = linkedVoiceSessionId(
                    session,
                    sdkSession.threadId,
                  );
                  if (import.meta.env.VITE_VITA_PILOT_ENABLED === "true" && session.runtimeMode === "vita" &&
                      sdkSession.boundSessionId && sdkSession.owner) {
                    setPilot({ id: sdkSession.boundSessionId, owner: sdkSession.owner,
                      signal: sdkSession.controller.signal, stop: () => {}, checkReceipt: () => {} });
                  }
                  if (sdkSession.boundSessionId)
                    registerVoiceSession?.(
                      sdkSession.boundSessionId,
                      sdkSession.threadId,
                    );
                } catch {
                  /* Se rechaza antes de conectar. */
                }
              }
              if (activeSession.current !== sdkSession && session.sessionId) {
                voiceClosing.current = revokeVoiceSession(
                  session.sessionId,
                  sdkSession.accessToken,
                ).then((closed) => {
                  failedRevocation.current = closed ? null : sdkSession;
                  return closed;
                });
              }
            }}
            onInvalidSession={() => {
              showToast(
                t(
                  "La sesión de voz recibida no es válida. Inténtalo de nuevo.",
                ),
                "err",
              );
              hangUp();
            }}
            onHangUp={hangUp}
            thinking={thinking}
            userLine={userLine}
            botLine={botLine}
            lastReply={lastReply}
            actions={actions}
            assertActive={() => assertSession(sdkSession, true)}
            onFallback={() => {
              wasConnectedRef.current = false;
              micLevel.release();
              setMode("fallback-choice");
            }}
            onQuotaExceeded={() => {
              wasConnectedRef.current = false;
              micLevel.release();
              setMode("quota-exceeded");
            }}
            onConsentBlocked={(error) => {
              if (activeSession.current !== sdkSession) return;
              showToast(t(legalConsentMessage(error)), "warn");
              hangUp();
            }}
          />
        </ConversationProvider>
      ) : (
        <VoiceShell
          actions={actions}
          micLevel={micLevel}
          active={voiceOpen}
          phase={
            assistant.state === "processing"
              ? "thinking"
              : assistant.state === "speaking"
                ? "speaking"
                : assistant.muted
                  ? "muted"
                  : "listening"
          }
          statusLabel={
            assistant.state === "processing"
              ? t("Procesando…")
              : assistant.state === "speaking"
                ? t("Respondiendo…")
                : assistant.muted
                  ? t("Micrófono silenciado")
                  : t("Escuchando…")
          }
          transcriptLine={
            (assistant.state === "listening" ||
              assistant.state === "processing") &&
            assistant.transcript
              ? assistant.transcript
              : botLine
          }
          lastReply={lastReply}
          muted={assistant.muted}
          onToggleMute={assistant.toggleMute}
          onHangUp={hangUp}
        />
      )}
    </>
  );
}

// ── Cuerpo de la sesión ElevenLabs (consume useConversation del provider) ──

interface ElevenVoiceBodyProps {
  transcript?: Transcript;
  compact: boolean;
  onStopReady: (stop: (() => Promise<void>) | null) => void;
  threadId: string;
  signal?: AbortSignal;
  onServerSession: (session: VoiceSession) => void;
  onInvalidSession: () => void;
  micLevel: ReturnType<typeof createVoiceMicLevel>;
  active: boolean;
  thinking: boolean;
  onHangUp: () => void;
  userLine: string;
  botLine: string;
  lastReply: VoiceReply | null;
  actions: VitaAction[];
  onFallback: () => void;
  onQuotaExceeded: () => void;
  onConsentBlocked: (error: unknown) => void;
  assertActive: () => void;
}

function ElevenVoiceBody({
  transcript,
  compact,
  onStopReady,
  threadId,
  signal,
  onServerSession,
  onInvalidSession,
  micLevel,
  active,
  thinking,
  onHangUp,
  userLine,
  botLine,
  lastReply,
  actions,
  onFallback,
  onQuotaExceeded,
  onConsentBlocked,
  assertActive,
}: ElevenVoiceBodyProps) {
  const sdkStarted = useRef(false);
  const disconnectAck = useRef<(() => void) | null>(null);
  const eleven = useConversation({
    onDisconnect: () => {
      sdkStarted.current = false;
      disconnectAck.current?.();
    },
  });
  const connectionAttempt = useRef<Promise<void>>(Promise.resolve());
  const stopReadyRef = useRef(onStopReady);
  stopReadyRef.current = onStopReady;
  useLayoutEffect(() => {
    stopReadyRef.current(async () => {
      // Una conexión que empezó antes del borrado también debe terminar.
      await connectionAttempt.current;
      if (!sdkStarted.current) return;
      // El hook devuelve void. Solo onDisconnect confirma el cierre del SDK.
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          disconnectAck.current = null;
          reject(new Error("Voice disconnect was not confirmed"));
        }, 5000);
        disconnectAck.current = () => {
          clearTimeout(timer);
          disconnectAck.current = null;
          resolve();
        };
        elevenRef.current.endSession();
      });
    });
    return () => {
      stopReadyRef.current(null);
    };
  }, []);
  const { t, lang } = useI18n();
  // Idioma leído por ref: la sesión de voz se abre con el idioma vigente al
  // arrancar (un cambio a mitad de llamada toma efecto en la siguiente
  // sesión — no se reconecta en caliente).
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const start = useCallback(async (isCancelled: () => boolean) => {
    try {
      assertActive();
      // El SDK solicita y conserva su propio microfono. No abrir un segundo
      // getUserMedia/AudioContext solamente para animar el orbe.
      // El servidor selecciona y verifica una versión aprobada para este
      // idioma antes de emitir la credencial. Vita replica solo ese idioma al
      // iniciar el SDK, sin sustituir prompt, herramientas ni identidad.
      const language = langRef.current;
      // KAN-167: el hilo estable `proactive-<id>` lo deriva el backend del JWT;
      // no se envía para no exponer el id del paciente. El origen de módulo de
      // Vita (si la voz se abrió desde el orbe) viaja acotado y saneado.
      const origin = readVitaVoiceOrigin();
      const sessionThread = threadId.startsWith("proactive-") ? undefined : threadId;
      // Sin origen se conserva la llamada de 3 argumentos del contrato existente.
      const session = origin
        ? await requestVoiceSession(language, sessionThread, signal, { moduleContext: origin })
        : await requestVoiceSession(language, sessionThread, signal);
      if (session) onServerSession(session);
      if (isCancelled()) return;
      assertActive();
      if (!session) {
        onFallback();
        return;
      }
      const options = voiceSessionStartOptions(session, threadId, language);
      const owner = sessionUserId(getAccessToken());
      const keywords = session.runtimeMode === "vita"
        ? await sessionVocabulary(owner,language,signal) : undefined;
      if (isCancelled() || signal?.aborted) return;
      assertActive();
      if (owner !== sessionUserId(getAccessToken())) return;
      sdkStarted.current = true;
      await eleven.startSession(keywords ? {
        ...options, overrides: { agent: { language }, asr: { keywords } },
      } : options);
      if (isCancelled() || signal?.aborted) await eleven.endSession();
    } catch (error) {
      if (!isCancelled() && !signal?.aborted) {
        if (error instanceof VoiceSessionContractError) onInvalidSession();
        else if (isLegalConsentError(error)) onConsentBlocked(error);
        else if (error instanceof VoiceQuotaExceededError) onQuotaExceeded();
        else onFallback();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    connectionAttempt.current = start(() => cancelled);
    return () => {
      cancelled = true;
      void elevenRef.current.endSession();
    };
  }, [start, active]);

  const phase: VoicePhase =
    eleven.status !== "connected" ? "connecting"
      : eleven.isSpeaking ? "speaking"
        : eleven.isMuted ? "muted"
          : thinking ? "thinking" : "listening";

  // Lector estable por ref: el orbe lo llama ~60/s y nunca debe capturar un
  // cierre obsoleto del hook de la conversación.
  const elevenRef = useRef(eleven);
  elevenRef.current = eleven;
  const readInput = useCallback(() => elevenRef.current.getInputVolume(), []);
  // La escena y el medidor comparten la muestra. No consultar el analizador
  // de frecuencias dos veces en el mismo cuadro.
  const sample = useRef({ at: -Infinity, value: 0 });
  const readAgentLevel = useCallback(() => {
    const now = performance.now();
    if (now - sample.current.at >= 1000 / 60) {
      sample.current.at = now;
      sample.current.value = readAgentOutputLevel(
        elevenRef.current.getOutputVolume,
        elevenRef.current.getOutputByteFrequencyData,
      );
    }
    return sample.current.value;
  }, []);

  const label =
    phase === "connecting" ? t("Conectando con Vita…")
      : phase === "speaking" ? t("Vita está hablando")
        : phase === "muted" ? t("Micrófono silenciado")
          : phase === "thinking" ? t("Pensando…") : t("Vita te escucha");

  // Vita habla del archivo: la lectura entra como contexto y el turno lo anuncia.
  const attachment = useVoiceCallAttachment((reading) => {
    try {
      assertActive();
    } catch (error) {
      onConsentBlocked(error);
      return;
    }
    // Sin conexión con el agente, la lectura igual queda en el chat de Vita.
    if (eleven.status !== "connected") return;
    eleven.sendContextualUpdate(t("El paciente compartió un archivo en esta llamada. Lectura de Vita del archivo: {reading}", { reading }));
    eleven.sendUserMessage(t("Te acabo de compartir un archivo."));
  });

  return (
    <VoiceShell
      actions={actions}
      active={active}
      attachment={attachment}
      elevenPresence
      compact={compact}
      // Nivel del agente compuesto: RMS del SDK + energía espectral real
      // (getOutputByteFrequencyData) con ganancia perceptual — el orbe
      // acompana la cadencia de la voz aunque la amplitud bruta sea baja.
      micLevel={micLevel}
      getOutputVolume={readAgentLevel}
      getInputVolume={readInput}
      phase={phase}
      statusLabel={label}
      transcript={transcript}
      lastReply={lastReply}
      transcriptLine={compact ? userLine || botLine : eleven.isSpeaking ? botLine : userLine}
      muted={eleven.isMuted}
      onToggleMute={() => eleven.setMuted(!eleven.isMuted)}
      onHangUp={onHangUp}
      onSendText={(text) => {
        try {
          assertActive();
        } catch (error) {
          onConsentBlocked(error);
          return;
        }
        void verifyLegalConsent("voice", langRef.current)
          .then(() => {
            assertActive();
            eleven.sendUserMessage(text);
          })
          .catch(onConsentBlocked);
      }}
    />
  );
}
