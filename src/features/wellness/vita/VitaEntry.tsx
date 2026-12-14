import { useHoldDictation } from "./useHoldDictation";
import { VitaAnswer } from "./VitaAnswer";
import { requestQuickVoice } from "./quick-store";
import { useLongPress } from "../explore/useLongPress";
import { QuickVoice } from "./QuickVoice";
/**
 * Entrada única de Vita (KAN-167): agente acompañante persistente con voz,
 * texto e imagen. Es la única API pública de la carpeta:
 *
 *   <VitaEntry module="diet" summary={{ mealsLogged: 2, mealsTotal: 4 }} />
 *
 * - `module` identifica la pantalla de origen, separa el historial local y
 *   elige las sugerencias rápidas.
 * - `summary` es un resumen corto del estado visible; se sanea en
 *   `context.ts` y nunca debe incluir datos personales.
 *
 * El disparador (`VitaOrb`) es un orbe flotante que puede minimizarse a una
 * pestaña compacta y muestra como máximo un aviso proactivo por día local.
 * El panel es un `IonModal` (foco atrapado, cierre con Escape, botón y fondo)
 * que devuelve el foco al disparador. La voz reutiliza el agente global
 * (`openVoice`); el texto y las imágenes, el servicio de chat existente.
 */
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { PatientFooter } from "../../../components/patient-footer";
import type { CSSProperties, ChangeEvent, FormEvent, KeyboardEvent, ReactNode, Ref } from "react";
import {
  IonActionSheet,
  IonAlert,
  IonButton,
  IonChip,
  IonIcon,
  IonInput,
  IonModal,
  IonNote,
  IonProgressBar,
  IonTextarea,
} from "@ionic/react";
import { CameraSource } from "@capacitor/camera";
import {
  alertCircleOutline,
  arrowUpOutline,
  chatbubbleEllipsesOutline,
  cloudOfflineOutline,
  attachOutline,
  cameraOutline,
  close,
  closeCircle,
  documentOutline,
  imagesOutline,
  informationCircle,
  mic,
  removeOutline,
  send as sendIcon,
  stop as stopIcon,
  trashOutline,
  appsOutline,
} from "ionicons/icons";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import { VitaPearl, type VitaPearlExpression } from "../../../components/brand/vita-pearl/VitaPearl";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { ChatRichText } from "../../../components/ChatRichText";
import { useVitaCallLabel } from "./call-label";
import { VitaWakeSetting } from "./VitaWake";
import { fetchThreadState } from "../../../utils/threadApi";
import type { HistoryMessage } from "../../../utils/chatHistory";
import { VitaActions } from "../../../components/chat/VitaActions";
import { useApp } from "../../../context/AppContext";
import { useVitaAttachmentDraft } from "../../../hooks/useVitaAttachmentDraft";
import { useI18n } from "../../../i18n/I18nContext";
import { captureChatImage, dataUrlToBlob } from "../../../services/media/camera-service";
import { VITA_ATTACHMENT_LIMIT, VITA_FILE_ACCEPT } from "../../../services/chat/vita-attachments-service";
import { setVitaVoiceOrigin } from "../../../services/chat/vita-origin";
import { chatTextForDisplay } from "../../../utils/chatNutritionVisibility";
import { collapseVoiceTranscript } from "../../../utils/voiceTranscript";
import { buildVitaModuleContext } from "./context";
import type { VitaModuleId, VitaModuleSummary } from "./context";
import { markVitaNudgeShown, readVitaMinimized, shouldShowVitaNudge, writeVitaMinimized } from "./dock";
import { useVitaConversation, type VitaLiveMessage } from "./useVitaConversation";
import { VITA_PROGRESS } from "../../../components/brand/CompanionOrb";
import { vitaBubble, type VitaBubbleMessage } from "./vita-bubble";
import { companionMessage, type CompanionData } from "./companion";
import { cachedMotorDay, motorPlanUserId } from "../calendar/motor-plan-api";
import { VitaNudge, VitaOrb } from "./VitaOrb";
import { onVitaPanelRequest, setVitaPanelExpanded } from "./panel-store";
import { VITA_AGENT_STATE_LABEL, showTimeAt, vitaAgentState } from "./agent-state";
import "./vita.css";

/** Acción directa de Vita vivo: cierra el panel y la ejecuta. */
export interface VitaLiveAction {
  id: string;
  label: string;
  run: () => void;
}

/**
 * Estado vacío proactivo (P2 · 07 · Vita vivo, AWA-201): saludo, una
 * propuesta con acción y nubes «Para ahora». Todo sale de datos reales del
 * día que calcula la pantalla de origen; sin datos, no se pinta.
 */
export interface VitaLive {
  greeting: string;
  progress?: string;
  proposal?: { text: string; action?: VitaLiveAction };
  chips: VitaLiveAction[];
}

export interface VitaEntryProps {
  /** Estado vacío proactivo; hoy solo lo aporta Inicio. */
  live?: VitaLive;
  companion?: CompanionData;
  explore?: {
    open: () => void;
    notices: { id: string; text: string; dismiss: () => void }[];
  };
  /** Pantalla de origen: separa el historial y viaja como contexto. */
  module: VitaModuleId;
  /** Resumen corto del estado visible (sin datos personales). */
  summary?: VitaModuleSummary;
  /**
   * `true` (por defecto): orbe flotante propio. `false`: sin orbe ni aviso; el
   * panel lo abren disparadores de la propia pantalla con `useVitaPanel()`
   * (cabeceras con orbe de Vita, como `WellnessFrame`).
   */
  docked?: boolean;
  /** Muestra el compositor de Inicio junto al panel, sin otro historial. */
  homeComposer?: boolean;
  /** En Inicio, el compositor pertenece al contenido y no a la barra inferior. */
  inlineHomeComposer?: boolean;
  /**
   * En el pie compartido: `false` monta solo el panel, sin compositor (Inicio
   * v2 lo sustituye por su barra flotante con el orbe de Vita, AWA-210).
   */
  composer?: boolean;
}

/** Nombre visible del módulo (clave i18n en español). */
const MODULE_LABEL: Record<VitaModuleId, string> = {
  assessments: "Cuestionarios de bienestar",
  community: "Comunidad",
  medications: "Medicamentos",
  weight: "Peso e IMC",
  symptoms: "Síntomas",
  home: "Inicio",
  protocol: "Protocolo",
  diet: "Dieta",
  exercise: "Ejercicio",
  "close-day": "Cerrar el día",
  goal: "Objetivo",
  profile: "Perfil",
  privacy: "Privacidad",
  notifications: "Notificaciones",
  vitals: "Signos vitales",
  plan: "Tu Plan de Bienestar",
  year: "Año 365",
};

/** Sugerencias rápidas por módulo (claves i18n en español). */
const MODULE_PROMPTS: Record<VitaModuleId, readonly string[]> = {
  assessments: [],
  community: [],
  medications: [],
  weight: [],
  symptoms: [],
  home: ["¿Qué me conviene priorizar hoy?", "¿Cómo voy con mi plan esta semana?"],
  protocol: ["¿Cómo completo mi protocolo de hoy?", "¿Qué paso me queda pendiente?"],
  diet: ["¿Qué puedo comer hoy según mi plan?", "Dame ideas para mi próxima comida."],
  exercise: ["¿Cómo hago mi rutina de hoy?", "¿Cómo adapto la rutina si tengo poco tiempo?"],
  "close-day": ["¿Cómo cierro mi día con buenos hábitos?", "¿Qué puedo mejorar mañana?"],
  goal: ["¿Cómo elijo un objetivo realista?", "¿Qué cambia si ajusto mi objetivo?"],
  profile: ["¿Qué puedo ajustar en mi plan?", "¿Cómo uso mejor la app?"],
  privacy: ["¿Qué datos uso en la app y para qué?", "¿Cómo exporto o borro mis datos?"],
  notifications: ["¿Qué recordatorios me conviene activar?", "¿Cómo ajusto mis horarios de aviso?"],
  vitals: ["¿Cómo registro mis signos vitales?", "¿Cómo leo la tendencia de mis registros?"],
  plan: ["¿Qué incluye mi plan de bienestar?", "¿Por dónde empiezo esta semana?"],
  year: ["¿Cómo leo mi calendario del año?", "¿Qué me dice mi resumen del mes?"],
};

/** Módulos donde el aviso proactivo no aparece (no compiten con la tarea). */
const QUIET_NUDGE_MODULES: ReadonlySet<string> = new Set(["home", "plan", "profile", "privacy", "notifications"]);

/** Retraso del aviso proactivo para no competir con la entrada de la pantalla. */
const NUDGE_DELAY_MS = 900;
/** El aviso se retira solo para no tapar contenido de forma prolongada. */
const NUDGE_VISIBLE_MS = 8000;

const ionButtonFocusTarget = (button: HTMLIonButtonElement) =>
  button.shadowRoot?.querySelector<HTMLElement>("[part=native]") ?? button;

export function VitaEntry(props: VitaEntryProps) {
  const footer = useContext(PatientFooter);
  if (props.inlineHomeComposer) return <VitaPanel {...props} docked={false} homeComposer />;
  if (footer === undefined) return <VitaPanel {...props} />;
  return footer && createPortal(<VitaPanel {...props} docked={false} homeComposer={props.composer !== false} footer />, footer);
}

const COMPANION_MODULES = new Set<VitaModuleId>(["diet", "profile", "exercise", "protocol"]);

/**
 * Perla Viva de Vita en el panel de chat (AWA-216): la misma de Inicio y voz,
 * decorativa. Sigue el estado real del chat y, sin lienzo, pinta la Perla
 * estática en lugar del orbe con rostro anterior.
 */
const ChatPearl = memo(function ChatPearl({ expression, reducedMotion, tone }: {
  expression: VitaPearlExpression;
  reducedMotion: boolean;
  tone: "light" | "dark";
}) {
  return (
    <VitaPearl
      variant="home"
      expression={expression}
      reducedMotion={reducedMotion}
      tone={tone}
      fallback={<img className="vita-chat-pearl" src={pearlSrc} alt="" width={318} height={360} draggable={false} />}
    />
  );
});

/** Pantallas sin compositor propio conservan la conversación al salir de voz. */
export function VoiceTextPanel({ onDismiss }: { onDismiss: () => void }) {
  return <VitaPanel module="home" docked={false} onExitVoiceChat={onDismiss} />;
}

const WINDOW_SIZE = 50;
const PAGE = 20;

const VoiceTurn = memo(function VoiceTurn({ id, role, text }: { id: string; role: string; text: string }) {
  return (
    <div data-turn={id} className={`vita-msg vita-msg-voice vita-msg-${role === "user" ? "user" : "bot"}`}>
      <div className="vita-bubble"><ChatRichText text={chatTextForDisplay(text)} /></div>
    </div>
  );
});

const TextTurn = memo(function TextTurn({
  message, failed, stopped, streaming, fresh, showTime, clock, onNavigate, onEdit,
}: {
  message: VitaLiveMessage;
  failed: boolean;
  stopped: boolean;
  streaming: boolean;
  fresh: boolean;
  showTime: boolean;
  clock: Intl.DateTimeFormat;
  onNavigate: () => void;
  onEdit: () => void;
}) {
  const { t } = useI18n();
  const isUser = message.role === "user";
  return (
    <div data-turn={message.id} className={`vita-msg ${isUser ? "vita-msg-user" : "vita-msg-bot"}${fresh ? " vita-msg-fresh" : ""}${failed ? " is-unsent" : ""}`}>
      <div className={`vita-bubble${message.failed ? " vita-bubble-failed" : ""}${streaming ? " is-streaming" : ""}`} role={message.failed ? "status" : undefined}>
        {isUser && message.attachments ? (
          <IonChip className="vita-file-chip">
            <IonIcon icon={imagesOutline} aria-hidden="true" />
            <span>{message.attachments === 1 ? t("1 adjunto") : t("{count} adjuntos", { count: String(message.attachments) })}</span>
          </IonChip>
        ) : null}
        {isUser
          ? (message.text || message.promptKey) && <p>{message.text || t(message.promptKey!)}</p>
          : message.text && <VitaAnswer streaming={streaming} text={chatTextForDisplay(message.text)} />}
        {message.actions?.length ? <VitaActions actions={message.actions} onNavigate={onNavigate} onEdit={onEdit} /> : null}
      </div>
      {failed ? (
        <span className="vita-msg-meta vita-msg-unsent">
          <IonIcon icon={alertCircleOutline} aria-hidden="true" />
          {t("No se envió")}
        </span>
      ) : stopped ? (
        <span className="vita-msg-meta">{t("Respuesta detenida")}</span>
      ) : streaming ? (
        <span className="vita-msg-meta">{t("Escribiendo…")}</span>
      ) : showTime ? (
        <span className="vita-msg-meta vita-msg-time">{clock.format(new Date(message.at))}</span>
      ) : null}
    </div>
  );
});

// Vive en el panel para sobrevivir al cierre del modal. Solo el campo y la
// sugerencia se suscriben. Cambiar de cuenta o módulo crea otro borrador.
function createPanelDraft(scope: string) {
  let value = "";
  const listeners = new Set<() => void>();
  return {
    scope,
    read: () => value,
    empty: () => !value.trim(),
    write(next: string) {
      if (value === next) return;
      value = next;
      listeners.forEach(notify => notify());
    },
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
  };
}

type PanelDraft = ReturnType<typeof createPanelDraft>;

function WhenDraftEmpty({ draft, children }: { draft: PanelDraft; children: ReactNode }) {
  return useSyncExternalStore(draft.subscribe, draft.empty) ? children : null;
}

function PanelComposer({ input, draft, preview, pending, busy, hasFiles, submit, stop }: {
  input: Ref<HTMLIonTextareaElement>;
  draft: PanelDraft;
  preview: string | null;
  pending: boolean;
  busy: boolean;
  hasFiles: boolean;
  submit: () => Promise<void>;
  stop: () => void;
}) {
  const { t } = useI18n();
  const text = useSyncExternalStore(draft.subscribe, draft.read);
  const onComposerKey = (event: KeyboardEvent<HTMLIonTextareaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <>
      <IonTextarea
        ref={input}
        rows={1}
        autoGrow
        enterkeyhint="send"
        className="vita-panel-input"
        aria-label={t("Escribe un mensaje…")}
        placeholder={t("Escribe un mensaje…")}
        value={preview === null ? text : preview || t("Te escucho…")}
        onIonInput={(event) => draft.write(event.detail.value ?? "")}
        onKeyDown={onComposerKey}
      />
      {pending ? (
        <IonButton
          className="vita-panel-send vita-panel-stop"
          aria-label={t("Detener respuesta")}
          onClick={stop}
        >
          <IonIcon slot="icon-only" icon={stopIcon} aria-hidden="true" />
        </IonButton>
      ) : (
        <IonButton
          className="vita-panel-send"
          aria-label={t("Enviar")}
          disabled={busy || (!text.trim() && !hasFiles)}
          onClick={() => void submit()}
        >
          <IonIcon slot="icon-only" icon={sendIcon} aria-hidden="true" />
        </IonButton>
      )}
    </>
  );
}

function VitaPanel({ onExitVoiceChat, module, summary, companion, explore, live, docked = true, homeComposer = false, inlineHomeComposer = false, footer = false }: VitaEntryProps & { footer?: boolean; onExitVoiceChat?: () => void }) {
  const openExploreAfterDismiss = useRef(false);
  const callLabel = useVitaCallLabel();
  const app = useApp();
  const { openVoice, voiceOpen, threadId, user, chatHistoryRevision } = app;
  const { t, lang } = useI18n();
  // AWA-202: la transcripción de voz se colapsa (parciales y «…» fuera) antes de pintarla.
  const voiceMessages = useMemo(() => collapseVoiceTranscript((app.chat ?? []).filter(message =>
    message.threadId === threadId && message.channel === "voice" && Boolean(chatTextForDisplay(message.text).trim())), lang), [app.chat, threadId, lang]);
  const appRef = useRef(app);
  appRef.current = app;
  const conversation = useVitaConversation(module, summary);
  const { reducedMotion } = useMotionPrefs();
  // Mismo estado que el texto `role="status"` de la cabecera y `.is-thinking`.
  const pearlExpression: VitaPearlExpression = conversation.failure ? "caring"
    : conversation.pending ? (conversation.thinking ? "thinking" : "speaking") : "rest";
  const namespace = conversation.namespace;
  // Sin hilo: el adjunto queda sin atar y el backend deriva el hilo del JWT.
  const draft = useVitaAttachmentDraft("", conversation.scope);
  const [open, setOpen] = useState(Boolean(onExitVoiceChat));
  // «Ahora no» oculta la propuesta mientras el panel siga abierto.
  const [proposalHidden, setProposalHidden] = useState(false);
  const runLive = (action: VitaLiveAction) => {
    setOpen(false);
    action.run();
  };
  // Resalte de respuesta nueva: solo la que llega con éxito mientras el panel
  // está abierto. Ni el historial restaurado ni un remontaje lo reproducen, y
  // al cerrar se descarta para no repetirlo al reabrir.
  const [seenReplyId, setSeenReplyId] = useState(conversation.replyId);
  const [freshReplyId, setFreshReplyId] = useState<string | null>(null);
  if (seenReplyId !== conversation.replyId) {
    setSeenReplyId(conversation.replyId);
    setFreshReplyId(open ? conversation.replyId : null);
  }
  if (!open && freshReplyId) setFreshReplyId(null);
  useEffect(() => {
    if (!open || !threadId || !user?.id) return;
    const controller = new AbortController();
    const hydrate = appRef.current.captureHistoryHydrator();
    const current = appRef.current.captureChatGuard();
    const load = async () => {
      let before: number | undefined;
      const pages: HistoryMessage[][] = [];
      do {
        const page = await fetchThreadState(threadId, user.id!, { before, limit: 100, syncVoice: !voiceOpen, signal: controller.signal });
        if (!page || page.threadId !== threadId || controller.signal.aborted || !current() ||
            appRef.current.observeChatHistory(page) !== "current") return;
        pages.push((page.messages ?? []).filter(message => message.channel === "voice"));
        const next = page.nextCursor;
        if (!page.hasMore || next == null || next <= (before ?? 0)) break;
        before = next;
      } while (!controller.signal.aborted);
      hydrate(pages.reverse().flat(), false);
    };
    void load();
    return () => controller.abort();
  }, [open, threadId, user?.id, chatHistoryRevision, voiceOpen]);
  const [minimized, setMinimized] = useState(readVitaMinimized);
  const [proposal, setProposal] = useState<VitaBubbleMessage>();
  const [nudge, setNudge] = useState(false);
  const panelDraft = useMemo(() => createPanelDraft(conversation.scope), [conversation.scope]);
  const [homeDraft, setHomeDraft] = useState({ scope: conversation.scope, text: "" });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [photosOnly, setPhotosOnly] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tab = useRef<HTMLIonButtonElement>(null);
  const attachmentButton = useRef<HTMLIonButtonElement>(null);
  const input = useRef<HTMLIonTextareaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const homePanelAction = useRef<"send" | "attach" | "camera" | null>(null);
  const titleId = `vita-panel-title-${module}`;
  const moduleName = t(MODULE_LABEL[module]);
  const busy = conversation.pending || draft.phase !== null;
  const homeText = homeDraft.scope === conversation.scope ? homeDraft.text : "";
  const setHomeText = (value: string) => setHomeDraft({ scope: conversation.scope, text: value });
  const locale = lang === "en" ? "en-US" : "es-ES";
  const agentState = vitaAgentState({
    voiceOpen,
    pending: conversation.pending,
    thinking: conversation.thinking,
    failure: conversation.failure,
  });
  const statusLabel = agentState === "voice"
    ? callLabel || t("Conectando con Vita…")
    : t(VITA_AGENT_STATE_LABEL[agentState], { modulo: moduleName });
  // Borrar la conversación es irreversible: se confirma antes.
  const [confirmClear, setConfirmClear] = useState(false);
  // Mensaje del usuario cuya respuesta se detuvo a petición (solo en memoria).
  const [stoppedId, setStoppedId] = useState<string | null>(null);
  const stop = () => {
    const last = [...conversation.messages].reverse().find((message) => message.role === "user");
    setStoppedId(last?.id ?? null);
    conversation.cancel();
    void input.current?.setFocus?.();
  };

  const target = useContext(PatientFooter);
  const previous = useRef({ scope: conversation.scope, summary, companion });
  useEffect(() => {
    const before = previous.current;
    previous.current = { scope: conversation.scope, summary, companion };
    if (!target || before.scope !== conversation.scope || companion?.unavailable || before.companion?.unavailable) return;
    const increased = (key: string) => {
      const current = summary?.[key];
      const last = before.summary?.[key];
      return typeof current === "number" && typeof last === "number" && current > last;
    };
    const step = String(before.summary?.pendingSteps ?? "").split(",").find(id =>
      id && !String(summary?.pendingSteps ?? "").split(",").includes(id));
    const progress = companion?.completed && !before.companion?.completed ? "exercise"
      : companion?.chest && !before.companion?.chest ? "chest"
      : increased("mealsLogged") || (companion?.water ?? 0) > (before.companion?.water ?? Infinity) ? "diet"
      : increased("protocolDone") ? step : undefined;
    if (progress) target.dispatchEvent(new CustomEvent(VITA_PROGRESS, { bubbles: true, detail: progress }));
  }, [conversation.scope, summary, companion, target]);

  // Los módulos con nube propia no compiten con el aviso genérico.
  const contextual = footer && COMPANION_MODULES.has(module);
  const allowNudge = !contextual && (docked || footer && homeComposer && !target?.querySelector(".app-dock") && !QUIET_NUDGE_MODULES.has(module)) && !minimized && !open;
  const owner = module === "profile" ? motorPlanUserId() : null;
  const profileDay = owner && target ? cachedMotorDay(owner) : undefined;
  const message = contextual && target && namespace && !open && !voiceOpen && !homeText && !minimized
    ? companionMessage(module, profileDay ? { ...summary, streakDays: profileDay.streak, day: profileDay.today } : summary ?? {},
        companion ?? {}, new Date().getHours(), t)
    : "";
  useEffect(() => {
    if (!message || !target || !namespace) return;
    return vitaBubble.say({ id: "companion." + module, source: module, text: message });
  }, [message, module, target, namespace]);

  useEffect(() => {
    if (!allowNudge || !shouldShowVitaNudge(namespace)) return;
    const timer = window.setTimeout(() => {
      if (!shouldShowVitaNudge(namespace)) return;
      markVitaNudgeShown(namespace);
      setNudge(true);
    }, NUDGE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [allowNudge, namespace]);

  // Con el panel abierto, los recordatorios superiores (KAN-176) se colocan
  // bajo la cabecera y la nota del panel: se mide su borde real (cambia con el
  // ancho, el idioma y la safe area) y se expone como variable CSS.
  const note = useRef<HTMLParagraphElement>(null);
  const placeOverlays = () => {
    const rect = note.current?.getBoundingClientRect();
    if (!rect?.bottom) return;
    // ion-toast suma 10 px a `--ion-safe-area-top`; se deja 8 px de aire.
    document.body.style.setProperty("--vita-overlay-top", `${Math.ceil(rect.bottom) - 2}px`);
    // El SOS rápido se aloja en la franja fija de la nota (nunca sobre los
    // mensajes): se expone su borde superior real.
    document.body.style.setProperty("--vita-note-top", `${Math.round(rect.top)}px`);
  };
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("vita-panel-open");
    window.addEventListener("resize", placeOverlays);
    return () => {
      window.removeEventListener("resize", placeOverlays);
      document.body.classList.remove("vita-panel-open");
      document.body.style.removeProperty("--vita-overlay-top");
      document.body.style.removeProperty("--vita-note-top");
    };
  }, [open]);

  useEffect(() => {
    if (!nudge) return;
    const timer = window.setTimeout(() => setNudge(false), NUDGE_VISIBLE_MS);
    // El aviso flota sobre el contenido: si la persona desplaza la pantalla
    // sigue con su tarea y el aviso se retira para no tapar acciones (QA 02-12).
    // `scroll` no burbujea: se escucha en captura sobre document.
    const dismissOnScroll = () => setNudge(false);
    document.addEventListener("scroll", dismissOnScroll, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("scroll", dismissOnScroll, { capture: true });
    };
  }, [nudge]);

  // El registro es el contenedor con scroll (no `.vita-panel-history`). Se
  // desplaza tras pintar para incluir la tarjeta de error y su botón.
  const logRef = useRef<HTMLDivElement>(null);
  const followReply = useRef(true);
  const previousTop = useRef(0);
  const lastRole = conversation.messages.at(-1)?.role;

  useEffect(() => {
    const log = logRef.current;
    if (!open) followReply.current = true;
    if (!open || !log || !(conversation.messages.length || voiceMessages.length)) return;
    if (lastRole === "user") followReply.current = true;
    const follow = () => {
      if (!followReply.current) return;
      log.scrollTop = log.scrollHeight;
      previousTop.current = log.scrollTop;
    };
    // El teclado, el borrador y las imágenes pueden cambiar de alto tras pintar.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
    observer?.observe(log);
    if (log.lastElementChild) observer?.observe(log.lastElementChild);
    const frame = requestAnimationFrame(follow);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [open, conversation.messages.length, conversation.pending, conversation.failure, lastRole, voiceMessages.length]);

  const openPanel = () => {
    setNudge(false);
    setOpen(true);
  };

  const setDock = (next: boolean) => {
    writeVitaMinimized(next);
    setMinimized(next);
    setNudge(false);
  };

  // Disparador externo que abrió el panel (modo `docked={false}`): recibe el foco al cerrar.
  const opener = useRef<HTMLElement | null>(null);
  const focusTrigger = () => requestAnimationFrame(() => (trigger.current ?? tab.current ?? opener.current)?.focus({ preventScroll: true }));

  const openHomePanel = (action: "send" | "attach" | "camera", origin: HTMLElement) => {
    opener.current = origin;
    homePanelAction.current = action;
    openPanel();
  };

  useEffect(() => {
    if (docked) return;
    return onVitaPanelRequest(context => {
      setProposal(context);
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    });
  }, [docked]);

  useEffect(() => {
    if (docked) return;
    setVitaPanelExpanded(open);
  }, [docked, open]);
  useEffect(() => () => { if (!docked) setVitaPanelExpanded(false); }, [docked]);

  const submit = async (value = panelDraft.read(), promptKey?: string) => {
    if (busy) return;
    const message = value.trim() || (draft.files.length ? t("Ayúdame a entender estos archivos.") : "");
    if (!message) return;
    const selectedPrompt = value === panelDraft.read() ? undefined : promptKey;
    const files = draft.take();
    if (!files) return;
    panelDraft.write("");
    setStoppedId(null);
    // El foco vuelve al campo: el botón de enviar queda deshabilitado tras enviar.
    void input.current?.setFocus?.();
    await conversation.send({ text: message, attachments: files, promptKey: selectedPrompt });
  };

  const submitFromHome = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = homeText.trim();
    if (busy || !message) return;
    openHomePanel("send", event.currentTarget);
    setHomeText("");
    // Los adjuntos solo se envían desde el panel, donde están a la vista.
    void conversation.send({ text: message });
  };

  const openModuleVoice = () => {
    // La sesión de voz recibe el mismo contexto acotado del módulo.
    setVitaVoiceOrigin(buildVitaModuleContext(module, summary));
    openVoice();
  };

  const attachFromCamera = (source: CameraSource) => {
    if (busy) return;
    void draft.attach(async () => {
      const photo = await captureChatImage(source, lang);
      if (!photo) return null;
      const extension = photo.mimeType === "image/png" ? "png" : "jpg";
      return new File([dataUrlToBlob(photo.dataUrl)], `${t("Foto adjunta")}.${extension}`, { type: photo.mimeType });
    });
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file && !busy) void draft.attach(() => file);
  };

  // El historial restaurado no conserva el texto libre (privacidad): esas
  // entradas no se pintan como burbujas vacías ni con textos de relleno.
  const visibleMessages = useMemo(() => conversation.messages.filter((message) =>
    message.role === "user" ? Boolean(message.text || message.promptKey || message.attachments) : Boolean(message.text || message.actions?.length)), [conversation.messages]);
  const attachmentTurn = visibleMessages.findLast(message => message.role === "user");
  const failedAttachment = attachmentTurn?.attachments && attachmentTurn.id === conversation.failedId;
  const consentNotice = conversation.failure === "consent" ? conversation.notice : "";
  // Anuncio único por respuesta completa (el registro no lee fragmentos sueltos).
  const lastReply = conversation.replyId
    ? conversation.messages.find((message) => message.id === conversation.replyId)
    : undefined;
  const announcement = lastReply?.text
    ? `${t("Vita respondió:")} ${chatTextForDisplay(lastReply.text)}`
    : "";
  const clock = useMemo(() => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }), [locale]);
  const closeAfterAction = useCallback(() => setOpen(false), []);
  const editAction = useCallback(() => {
    if (panelDraft.empty()) panelDraft.write(t("Quiero corregir el registro de Vita.") + " ");
    void input.current?.setFocus();
  }, [panelDraft, t]);

  // Ventana de altura variable. Conserva un turno visible al sustituir una
  // página para que ni la carga de imágenes ni el teclado cambien el ancla.
  const total = voiceMessages.length + visibleMessages.length;
  const tail = Math.max(0, total - WINDOW_SIZE);
  const [page, setPage] = useState<number | null>(null);
  const start = page === null ? tail : Math.min(page, tail);
  const end = Math.min(total, start + WINDOW_SIZE);
  const voicePage = voiceMessages.slice(start, end);
  const textStart = Math.max(0, start - voiceMessages.length);
  const textPage = visibleMessages.slice(textStart, Math.max(0, end - voiceMessages.length));
  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null);
  const movePage = (step: number) => {
    const log = logRef.current;
    if (!log || anchor.current) return;
    const next = Math.min(tail, Math.max(0, start + step));
    if (next === start) return;
    const rows = log.querySelectorAll<HTMLElement>("[data-turn]");
    const node = rows[step < 0 ? 0 : rows.length - 1];
    if (node) anchor.current = { node, top: node.getBoundingClientRect().top };
    followReply.current = false;
    setPage(next === tail ? null : next);
  };
  useLayoutEffect(() => {
    const log = logRef.current;
    const pin = anchor.current;
    anchor.current = null;
    if (log && pin?.node.isConnected) {
      log.scrollTop += pin.node.getBoundingClientRect().top - pin.top;
      previousTop.current = log.scrollTop;
    }
  }, [start]);
  useEffect(() => {
    if (!open || lastRole === "user" || !total) setPage(null);
  }, [open, lastRole, total]);

  const dictation = useHoldDictation(conversation.scope, lang,
    open && !busy && !voiceOpen && !draft.files.length,
    words => { void conversation.send({ text: words }); },
    early => app.showToast(early
      ? t("El micrófono aún no estaba listo. Mantén pulsado hasta ver «Te escucho».")
      : t("No pude escucharte. Puedes escribir en el chat."), "warn"),
  );
  const holdMic = useLongPress(() => {
    if (!voiceOpen && !busy) requestQuickVoice();
  });
  const homeAttachment = (action: "attach" | "camera") => (
    <IonButton
      fill="clear"
      type="button"
      className={`vita-home-tool vita-home-${action}`}
      aria-label={action === "camera" ? t("Adjuntar foto") : t("Adjuntar al chat")}
      aria-haspopup="dialog"
      disabled={busy || draft.files.length >= VITA_ATTACHMENT_LIMIT}
      onClick={(event) => {
        openHomePanel(action, ionButtonFocusTarget(event.currentTarget));
        if (homeText.trim() && panelDraft.empty()) {
          panelDraft.write(homeText);
          setHomeText("");
        }
      }}
    >
      <IonIcon slot="icon-only" icon={action === "camera" ? cameraOutline : attachOutline} aria-hidden="true" />
    </IonButton>
  );

  return (
    <>
      {!docked && !open && !voiceOpen && !app.panicOpen && !app.sosActive && (
        <QuickVoice key={conversation.scope} busy={busy} send={conversation.send}
          reply={lastReply} onChat={openPanel} />
      )}
      {footer && nudge && !open && <VitaNudge onOpen={openPanel} onDismiss={() => setNudge(false)} />}
      {homeComposer && (
        <form
          className={`vita-home-composer${inlineHomeComposer ? " vita-home-composer-inline" : ""}${voiceOpen ? " vita-voice-active" : ""}`}
          data-vita-home-composer
          data-vita-context={module}
          aria-label={t("Conversación con Vita")}
          tabIndex={-1}
          onSubmit={submitFromHome}
        >
          {!inlineHomeComposer && homeAttachment("attach")}
          {voiceOpen && <IonNote className="vita-composer-call-label" role="status">{callLabel || t("Conectando con Vita…")}</IonNote>}
          <IonInput
            key={lang}
            type="text"
            className="vita-home-input"
            aria-label={t("Escribe a Vita…")}
            placeholder={inlineHomeComposer ? t("Pregúntale a Vita") : t("Escribe a Vita…")}
            autocomplete="off"
            enterkeyhint="send"
            value={homeText}
            onIonInput={(event) => setHomeText(event.detail.value ?? "")}
          />
          <div className="vita-home-tools">
            {inlineHomeComposer && homeAttachment("camera")}
            {inlineHomeComposer && homeAttachment("attach")}
            {footer && !homeText.trim() && <IonButton type="button" fill="clear" className="vita-home-tool vita-home-history"
              aria-label={t("Abrir chat")} aria-haspopup="dialog"
              onClick={event => { opener.current = ionButtonFocusTarget(event.currentTarget); openPanel(); }}>
              <IonIcon slot="icon-only" icon={chatbubbleEllipsesOutline} />
            </IonButton>}
            <IonButton
              type="submit"
              className="vita-home-tool vita-home-send"
              hidden={(footer || inlineHomeComposer) && !homeText.trim()}
              aria-label={t("Enviar")}
              aria-haspopup="dialog"
              disabled={busy || !homeText.trim()}
            >
              <IonIcon slot="icon-only" icon={arrowUpOutline} aria-hidden="true" />
            </IonButton>
            <IonButton
              type="button"
              {...holdMic}
              className="vita-home-tool vita-home-mic"
              aria-label={t("Hablar con Vita")}
              aria-haspopup="dialog"
              onClick={openModuleVoice}
            >
              <IonIcon slot="icon-only" icon={mic} aria-hidden="true" />
            </IonButton>
          </div>
        </form>
      )}
      {docked && <VitaOrb
        module={module}
        label={t("Preguntar a Vita sobre {modulo}", { modulo: moduleName })}
        open={open}
        minimized={minimized}
        nudge={nudge}
        triggerRef={trigger}
        tabRef={tab}
        onOpen={openPanel}
        onRestore={() => {
          setDock(false);
          focusTrigger();
        }}
        onDismissNudge={() => {
          setNudge(false);
          focusTrigger();
        }}
      />}

      <IonModal
        isOpen={open}
        className="vita-panel-modal"
        aria-labelledby={titleId}
        onDidPresent={() => {
          placeOverlays();
          const action = homePanelAction.current;
          homePanelAction.current = null;
          if (action === "attach" || action === "camera") {
            setPhotosOnly(action === "camera");
            // Ionic devuelve el foco a este botón al cerrar el selector.
            if (attachmentButton.current) ionButtonFocusTarget(attachmentButton.current).focus();
            setSheetOpen(true);
          } else if (!action && (!panelDraft.empty() || explore?.notices.length)) {
            // Permite revisar el borrador sin que el teclado de iOS cubra el panel.
            document.getElementById(titleId)?.focus();
          } else if (!action) {
            void input.current?.setFocus();
          }
        }}
        onDidDismiss={() => {
          setProposal(undefined);
          setOpen(false);
          setSheetOpen(false);
          setPhotosOnly(false);
          onExitVoiceChat?.();
          homePanelAction.current = null;
          if (openExploreAfterDismiss.current) {
            openExploreAfterDismiss.current = false;
            explore?.open();
          } else {
            focusTrigger();
          }
        }}
      >
        <section
          className={`vita-panel${conversation.pending ? " is-thinking" : ""}`}
          data-agent-state={agentState}
          data-vita-panel={module}
          onKeyDown={(event) => {
            // Escape cierra aunque el foco esté en un control interno.
            if (event.key === "Escape" && !sheetOpen) {
              event.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <header className="vita-panel-head">
            <span className="vita-panel-avatar" aria-hidden="true">
              <ChatPearl expression={pearlExpression} reducedMotion={reducedMotion} tone="light" />
            </span>
            <div className="vita-panel-identity">
              <h2 id={titleId} tabIndex={-1}>Vita</h2>
              <p className="vita-panel-status" role="status">
                <span className="vita-state-dot" aria-hidden="true" />
                <span>{statusLabel}</span>
              </p>
            </div>
            {explore && <IonButton
              fill="clear"
              className="vita-panel-icon"
              aria-label={t("Explorar")}
              onClick={() => {
                openExploreAfterDismiss.current = true;
                setOpen(false);
              }}
            >
              <IonIcon slot="icon-only" icon={appsOutline} aria-hidden="true" />
            </IonButton>}
            <IonButton
              fill="clear"
              className="vita-panel-icon"
              disabled={!conversation.messages.length}
              aria-label={t("Borrar el historial de Vita en {modulo}", { modulo: moduleName })}
              aria-haspopup="dialog"
              onClick={() => setConfirmClear(true)}
            >
              <IonIcon slot="icon-only" icon={trashOutline} aria-hidden="true" />
            </IonButton>
            {docked && <IonButton
              fill="clear"
              className="vita-panel-icon"
              aria-label={t("Minimizar Vita")}
              onClick={() => {
                setOpen(false);
                setDock(true);
              }}
            >
              <IonIcon slot="icon-only" icon={removeOutline} aria-hidden="true" />
            </IonButton>}
            <IonButton fill="clear" className="vita-panel-icon" aria-label={t("Cerrar Vita")} onClick={() => setOpen(false)}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
          </header>

          <div ref={history} className="vita-panel-history">
            {proposal && proposal.source === module && (
              <div className="vita-panel-explore">
                <p>{proposal.text}</p>
                <WhenDraftEmpty draft={panelDraft}>
                  <IonButton fill="clear" onClick={() => {
                    panelDraft.write(proposal.action?.prompt ?? t("¿Me explicas este mensaje? «{message}»", { message: proposal.text }));
                    setProposal(undefined);
                    void input.current?.setFocus();
                  }}>{proposal.action?.prompt ?? t("Pregúntale a Vita")}</IonButton>
                </WhenDraftEmpty>
              </div>
            )}
            {explore && explore.notices.length > 0 && (
              <div className="vita-panel-explore" role="status">
                {explore.notices.map((notice) => (
                  <div key={notice.id}>
                    <p>{notice.text}</p>
                    <IonButton fill="clear" onClick={notice.dismiss}>{t("Entendido")}</IonButton>
                  </div>
                ))}
              </div>
            )}
            <p ref={note} className="vita-panel-note" role="note">
              <IonIcon icon={informationCircle} aria-hidden="true" />
              <span>{t("Vita te orienta sobre hábitos. No diagnostica ni cambia tratamientos.")}</span>
            </p>

            <div ref={logRef} onScroll={({ currentTarget: log }) => {
              // Un evento pendiente puede llegar cuando la respuesta ya creció.
              // Solo dejamos de seguirla al desplazarnos hacia mensajes anteriores.
              const top = Math.max(0, log.scrollTop);
              const remaining = log.scrollHeight - log.clientHeight - top;
              if (top < 48 && start > 0 && top < previousTop.current) movePage(-PAGE);
              else if (remaining < 48 && end < total && top > previousTop.current) movePage(PAGE);
              else if (remaining < 48 && end === total) followReply.current = true;
              // WebKit ajusta el desplazamiento unos píxeles al sustituir
              // «Pensando…» por la respuesta. No confundirlo con leer arriba.
              else if (previousTop.current - top > 8) followReply.current = false;
              if (!followReply.current || top > previousTop.current) previousTop.current = top;
            }} className="vita-panel-log" role="log" aria-live={conversation.pending ? "off" : "polite"} aria-busy={conversation.pending} aria-label={t("Conversación con Vita")}>
              <div className="vita-wake-row"><VitaWakeSetting /></div>
              {!voiceMessages.length && !visibleMessages.length && (
                <div className={`vita-panel-empty${live ? " is-live" : ""}`}>
                  {live && (
                    <div className="vita-live">
                      <span className="vita-live-orb" aria-hidden="true">
                        <ChatPearl expression={pearlExpression} reducedMotion={reducedMotion} tone="light" />
                      </span>
                      <h3 className="vita-live-hello">{live.greeting}</h3>
                      {live.progress && (
                        <p className="vita-live-progress">
                          <span className="vita-provenance">{t("De tu plan de hoy")}</span>
                          {live.progress}
                        </p>
                      )}
                      {live.proposal && !proposalHidden && (
                        <div className="vita-live-card" role="group" aria-labelledby={`${titleId}-proposal`}>
                          <p className="vita-kind" id={`${titleId}-proposal`}>{t("Te recomiendo")}</p>
                          <p>{live.proposal.text}</p>
                          {live.proposal.action && (
                            <div className="vita-live-card-actions">
                              <IonButton size="small" className="vita-live-primary" onClick={() => runLive(live.proposal!.action!)}>
                                {live.proposal.action.label}
                              </IonButton>
                              <IonButton size="small" fill="clear" onClick={() => setProposalHidden(true)}>
                                {t("Ahora no")}
                              </IonButton>
                            </div>
                          )}
                        </div>
                      )}
                      {live.chips.length > 0 && (
                        <>
                          <p className="vita-live-label">{t("Para ahora")}</p>
                          <div className="vita-live-chips">
                            {live.chips.map((chip, index) => (
                              <button key={chip.id} type="button" className="vita-live-chip"
                                style={{ "--vita-i": index } as CSSProperties} onClick={() => runLive(chip)}>
                                {chip.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <p>{t("Pregúntame sobre lo que ves en esta pantalla.")}</p>
                  <div className="vita-panel-prompts">
                    {MODULE_PROMPTS[module].map((prompt, index) => (
                      <IonButton key={prompt} fill="outline" size="small" disabled={busy} style={{ "--vita-i": index } as CSSProperties} onClick={() => void submit(t(prompt), prompt)}>
                        {t(prompt)}
                      </IonButton>
                    ))}
                  </div>
                </div>
              )}
              {start > 0 && <IonButton fill="clear" onClick={() => movePage(-PAGE)}>
                {t("Mensajes anteriores")}
              </IonButton>}
              {voicePage.length > 0 && (
                <p className="vita-log-divider">{t("Conversación por voz")}</p>
              )}
              {voicePage.map(message => <VoiceTurn key={message.id} id={message.id} role={message.role} text={message.text} />)}
              {voicePage.length > 0 && textPage.length > 0 && (
                <p className="vita-log-divider">{t("Por escrito")}</p>
              )}
              {textPage.map((message, offset) => {
                const index = textStart + offset;
                return <TextTurn key={message.id} message={message}
                  failed={message.role === "user" && conversation.unsentIds.includes(message.id)}
                  stopped={message.id === stoppedId && !conversation.pending}
                  streaming={message.role === "bot" && conversation.pending && index === visibleMessages.length - 1}
                  fresh={message.id === freshReplyId}
                  showTime={showTimeAt(visibleMessages, index)}
                  clock={clock} onNavigate={closeAfterAction} onEdit={editAction}
                />;
              })}
              {end < total && <IonButton fill="clear" onClick={() => movePage(PAGE)}>
                {t("Mensajes siguientes")}
              </IonButton>}
              {conversation.thinking && Boolean(attachmentTurn?.attachments) && (
                <div className="vita-analysis" role="status">
                  <IonIcon icon={imagesOutline} aria-hidden="true" />
                  {t("Revisando tus archivos…")}
                  <IonProgressBar type="indeterminate" />
                </div>
              )}
              {conversation.thinking && !attachmentTurn?.attachments && (
                <div className="vita-msg vita-msg-bot vita-thinking" role="status">
                  {conversation.buffered ? t("Recibirás la respuesta completa en un solo mensaje.") : t("Vita está escribiendo…")}
                  <span className="vita-thinking-dots"><i /><i /><i /></span>
                </div>
              )}
              {!conversation.pending && (conversation.failure === "offline" || conversation.failure === "service") && (
                <div className={`vita-turn-error is-${conversation.failure}`} role="alert">
                  <IonIcon icon={conversation.failure === "offline" ? cloudOfflineOutline : alertCircleOutline} aria-hidden="true" />
                  <div>
                    <p className="vita-turn-error-title">
                      {conversation.failure === "offline" ? t("Sin conexión") : t("Vita no pudo responder")}
                    </p>
                    <p>
                      {conversation.failure === "offline"
                        ? t("Tu último mensaje no se envió. Revisa tu conexión a internet y vuelve a intentarlo.")
                        : conversation.notice}
                    </p>
                    {Boolean(failedAttachment) && (
                      <>
                        <p>{t("Vuelve a adjuntar el archivo o descríbelo en el chat.")}</p>
                        <IonButton fill="outline" onClick={() => {
                          if (panelDraft.empty() && attachmentTurn?.text) panelDraft.write(attachmentTurn.text);
                          setSheetOpen(true);
                        }}>{t("Volver a adjuntar")}</IonButton>
                      </>
                    )}
                    {conversation.retryable && (
                      <IonButton size="small" fill="outline" className="vita-turn-retry" aria-label={t("Reintentar el último mensaje")} onClick={() => void conversation.retry()}>
                        {t("Reintentar el último mensaje")}
                      </IonButton>
                    )}
                  </div>
                </div>
              )}
            </div>
            <p className="vita-sr-only" aria-live="polite">{announcement}</p>
          </div>

          {(consentNotice || draft.error || draft.files.length > 0 || draft.phase) && (
            <div className="vita-panel-draft">
              <div role="status" aria-live="polite">
                {draft.phase === "uploading" && t("Subiendo adjunto a Vita…")}
                {draft.phase === "removing" && t("Quitando adjunto…")}
                {!draft.phase && draft.files.length === VITA_ATTACHMENT_LIMIT && t("Ya tienes el máximo de adjuntos para este mensaje.")}
              </div>
              {(consentNotice || draft.error) && (
                <IonNote role="alert" color="danger">{consentNotice || draft.error}</IonNote>
              )}
              {draft.phase === "uploading" && (
                <>
                  <IonProgressBar type="indeterminate" aria-hidden="true" />
                  <IonButton fill="clear" size="small" onClick={draft.cancelUpload}>{t("Cancelar carga")}</IonButton>
                </>
              )}
              <div className="vita-panel-files">
                {draft.files.map((file) => {
                  const name = file.kind === "image" ? t("Imagen adjunta") : t("Archivo");
                  return (
                    <IonChip className="vita-file-chip" key={file.attachmentId}>
                      <IonIcon icon={file.kind === "image" ? imagesOutline : documentOutline} aria-hidden="true" />
                      <span>{name}</span>
                      <IonButton
                        fill="clear"
                        disabled={busy}
                        aria-label={t("Quitar adjunto: {name}", { name })}
                        onClick={() => void draft.remove(file.attachmentId)}
                      >
                        <IonIcon slot="icon-only" icon={closeCircle} aria-hidden="true" />
                      </IonButton>
                    </IonChip>
                  );
                })}
              </div>
            </div>
          )}

          <div className="vita-panel-composer">
            <input
              ref={fileInput}
              type="file"
              accept={VITA_FILE_ACCEPT}
              data-vita-file-input
              aria-label={t("Archivo para el chat")}
              hidden
              onChange={onFile}
            />
            <IonButton
              ref={attachmentButton}
              fill="clear"
              className="vita-panel-tool"
              aria-label={t("Adjuntar al chat")}
              disabled={busy || draft.files.length >= VITA_ATTACHMENT_LIMIT}
              onClick={() => setSheetOpen(true)}
            >
              <IonIcon slot="icon-only" icon={attachOutline} aria-hidden="true" />
            </IonButton>
            <IonButton
              fill="clear"
              className="vita-panel-tool"
              aria-label={t("Hablar con Vita")}
              title={t("Mantén pulsado para dictar. Suelta para enviar.")}
              {...dictation.handlers}
              onClick={event => { if (!dictation.consumeClick(event)) openModuleVoice(); }}
            >
              <IonIcon slot="icon-only" icon={mic} aria-hidden="true" />
            </IonButton>
            <PanelComposer
              key={panelDraft.scope}
              input={input}
              draft={panelDraft}
              preview={dictation.preparing ? t("Preparando el micrófono…") : dictation.preview}
              pending={conversation.pending}
              busy={busy}
              hasFiles={Boolean(draft.files.length)}
              submit={submit}
              stop={stop}
            />
          </div>
        </section>

        <IonAlert
          isOpen={confirmClear}
          header={t("¿Borrar esta conversación?")}
          message={t("Se borra lo que hablaste con Vita en {modulo} en este dispositivo. No se puede deshacer.", { modulo: moduleName })}
          onDidDismiss={() => setConfirmClear(false)}
          buttons={[
            { text: t("Cancelar"), role: "cancel" },
            { text: t("Borrar"), role: "destructive", handler: () => { setStoppedId(null); conversation.clear(); } },
          ]}
        />
        <IonActionSheet
          isOpen={sheetOpen}
          header={t("Adjuntar al chat")}
          onDidDismiss={() => { setSheetOpen(false); setPhotosOnly(false); }}
          buttons={[
            { text: t("Tomar foto"), icon: cameraOutline, handler: () => attachFromCamera(CameraSource.Camera) },
            { text: t("Fotos"), icon: imagesOutline, handler: () => attachFromCamera(CameraSource.Photos) },
            ...(!photosOnly ? [{ text: t("Archivo"), icon: documentOutline, handler: () => fileInput.current?.click() }] : []),
            { text: t("Cancelar"), role: "cancel" },
          ]}
        />
      </IonModal>
    </>
  );
}
