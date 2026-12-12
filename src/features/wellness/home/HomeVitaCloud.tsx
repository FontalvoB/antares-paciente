import { PatientFooter } from "../../../components/patient-footer";
import { useContext, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { IonButton } from "@ionic/react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import { VitaPearl, type VitaPearlHandle } from "../../../components/brand/vita-pearl/VitaPearl";
import { voicePhaseExpression } from "../../../components/brand/vita-pearl/voice-expression";
import { useApp } from "../../../context/AppContext";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { light } from "../../../services/haptics";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitaSuggestion } from "../vita/vita-suggestions";
import { readVitaCallLevel, useVitaCallPresence } from "../vita/call-presence";
import { vitaBubble } from "../vita/vita-bubble";
import { HomeVitaBubble } from "./HomeVitaBubble";
import { BUBBLE_TIMING, useVitaBubbleSchedule } from "./useVitaBubbleSchedule";

let bouncedThisSession = false;
const seenTipsThisSession = new Set<string>();

export function HomeVitaCloud({
  children,
  headRef,
  suggestion,
  loading,
  expanded,
  onOpen,
  onDismiss,
  intro,
  activeCallLabel,
  blocked = false,
  inView = true,
  delay = 0,
}: {
  children?: ReactNode;
  headRef?: Ref<HTMLDivElement>;
  suggestion: VitaSuggestion | null;
  loading: boolean;
  expanded: boolean;
  onOpen: () => void;
  onDismiss?: () => void;
  intro?: { text: string; startVoice: () => void };
  activeCallLabel?: string;
  blocked?: boolean;
  inView?: boolean;
  /** Retraso de la capa "nube" en la entrada de Inicio. */
  delay?: number;
}) {
  const { t } = useI18n();
  const { reducedMotion, transition } = useMotionPrefs();
  const { voiceOpen, voiceMinimized } = useApp();
  // AWA-216: con la llamada minimizada, la Perla de Inicio sigue la fase real
  // y lee el nivel que la llamada ya muestreó (voz del paciente al escuchar,
  // de Vita al hablar). Sin llamada minimizada, reposa.
  const call = useVitaCallPresence();
  const liveCall = voiceOpen && voiceMinimized && call ? call : null;
  const expression = liveCall ? voicePhaseExpression(liveCall.phase, liveCall.muted) : "rest";
  const orb = useAnimationControls();
  const pearl = useRef<VitaPearlHandle>(null);
  // Abrir Vita no espera a la Perla: la acción original va primero y el saludo la acompaña.
  const withGreeting = (open: () => void) => () => {
    open();
    pearl.current?.greet();
  };
  const openVita = withGreeting(onOpen);
  const orbButtonRef = useRef<HTMLIonButtonElement>(null);
  const [introFinished, setIntroFinished] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const notice = !loading && suggestion?.id !== "ask" ? suggestion : null;
  const tipText = notice && t(notice.text, notice.params);
  const content = activeCallLabel ? { key: "call", kind: "call", text: activeCallLabel, action: t("Restaurar llamada"), open: openVita }
    : intro && !introFinished ? { key: "intro", kind: "intro", text: intro.text, action: t("Hablar con Vita"), open: () => {
      setIntroFinished(true);
      withGreeting(intro.startVoice)();
    } }
    : notice && tipText ? { key: `${notice.id}:${tipText}`, kind: "tip", text: tipText, action: undefined, open: openVita }
    : null;
  const key = content?.key ?? null;
  const tip = content?.kind === "tip";
  const persistent = content?.kind === "call";
  const bubble = useVitaBubbleSchedule({
    contentKey: key, blocked, inView, persistent,
    visibleMs: content?.kind === "intro" ? BUBBLE_TIMING.introVisibleMs : BUBBLE_TIMING.visibleMs,
    onExpire: () => setIntroFinished(true),
  });
  const floating = Boolean(useContext(PatientFooter)) && !persistent;
  const visibleText = bubble.visible ? content?.text : undefined;
  useEffect(() => {
    if (!floating || !visibleText || !key) return;
    return vitaBubble.say({ id: key, source: "home", text: visibleText });
  }, [floating, key, visibleText]);
  const wasVisible = useRef<string | null>(null);
  const announcedCall = useRef(false);
  useEffect(() => {
    if (wasVisible.current === "intro" && (!visibleText || key !== "intro")) setIntroFinished(true);
    if (!persistent) announcedCall.current = false;
    if (!visibleText || !key) {
      wasVisible.current = null;
      setAnnouncement("");
      return;
    }
    if (wasVisible.current === key) return;
    wasVisible.current = key;
    if (bubble.firstAppearance || (persistent && !announcedCall.current)) {
      if (persistent) announcedCall.current = true;
      setAnnouncement(t("Vita: {text}", { text: visibleText }));
    }
    if (!tip) return;
    if (!reducedMotion) pearl.current?.greet();
    if (seenTipsThisSession.has(key)) return;
    const first = seenTipsThisSession.size === 0;
    seenTipsThisSession.add(key);
    if (first || bouncedThisSession) return;
    bouncedThisSession = true;
    light();
    if (!reducedMotion) void orb.start({ scale: [1, 1.08, 1], transition: transition("playful") });
  }, [bubble.firstAppearance, key, orb, persistent, reducedMotion, t, tip, transition, visibleText]);

  const dismissBubble = () => {
    bubble.hide();
    if (content?.kind === "intro") setIntroFinished(true);
    else onDismiss?.();
    const button = orbButtonRef.current;
    (button?.shadowRoot?.querySelector<HTMLElement>('[part="native"]') ?? button)?.focus();
  };

  return (
    <>
      <div className="hm2-head-row" ref={headRef}>
        {children}
        <motion.div className="hm2-hero-orb"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          transition={{ ...transition("momentum"), delay }}>
          <motion.div className="hm2-orb-bounce" animate={orb}>
            <span className="hm2-call-wave hm2-call-wave-one" aria-hidden="true" />
            <span className="hm2-call-wave hm2-call-wave-two" aria-hidden="true" />
            <span className="hm2-call-wave hm2-call-wave-three" aria-hidden="true" />
            <span className="hm2-orb-art" aria-hidden="true">
              <VitaPearl
                ref={pearl}
                variant="home"
                size="hero"
                expression={expression}
                reducedMotion={reducedMotion}
                ambient
                readInputLevel={expression === "listening" ? readVitaCallLevel : undefined}
                readOutputLevel={expression === "speaking" ? readVitaCallLevel : undefined}
                // Con la llamada a pantalla completa encima, Inicio no se ve: la Perla duerme.
                paused={Boolean(voiceOpen && !voiceMinimized)}
                fallback={<img className="hm2-pearl" src={pearlSrc} alt="" width={318} height={360} draggable={false} />}
              />
            </span>
            <span className="hm2-ai-tag" aria-hidden="true">{t("IA")}</span>
            <IonButton ref={orbButtonRef} fill="clear" className="hm2-hero-orb-action" onClick={openVita}
              aria-label={t("Abrir Vita, tu agente de salud con IA")} aria-haspopup="dialog" aria-expanded={expanded}
              // Presionar aplasta la Perla; un scroll que cancela el toque la suelta sin rebote.
              onPointerDown={(event) => { if (event.button === 0) pearl.current?.press(); }}
              onPointerUp={() => pearl.current?.release(true)}
              onPointerCancel={() => pearl.current?.release(false)}
              onPointerLeave={() => pearl.current?.release(false)}
              onKeyDown={(event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) pearl.current?.press(); }}
              onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") pearl.current?.release(true); }}
              onBlur={() => pearl.current?.release(false)} />
          </motion.div>
        </motion.div>
      </div>
      <div className="hm2-bubble-space">
        <AnimatePresence>
          {!floating && bubble.visible && content && (
            <HomeVitaBubble key={content.key} text={content.text} action={content.action} live={persistent}
              expanded={expanded} onOpen={content.open} onDismiss={persistent ? undefined : dismissBubble} onHold={bubble.hold} />
          )}
        </AnimatePresence>
      </div>
      <span className="wl-sr-only" aria-live="polite">{!floating && announcement}</span>
    </>
  );
}
