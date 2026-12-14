import { PatientFooter } from "../../../components/patient-footer";
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { light } from "../../../services/haptics";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitaSuggestion } from "../vita/vita-suggestions";
import { vitaBubble } from "../vita/vita-bubble";
import { useHomeEntrance } from "./home-motion";
import { HomeVitaBubble } from "./HomeVitaBubble";
import { BUBBLE_TIMING, useVitaBubbleSchedule } from "./useVitaBubbleSchedule";

let tipHapticPlayedThisSession = false;
const seenTipsThisSession = new Set<string>();

interface CloudProps {
  greeting?: string;
  localDate?: string;
  children?: ReactNode;
  goalProgress?: ReactNode;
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
}

/** El reloj y los datos del plan actualizan Inicio sin cambiar necesariamente la cabecera. */
export function HomeVitaCloud({ suggestion, intro, onOpen, onDismiss, ...props }: CloudProps) {
  const { t } = useI18n();
  const latest = useRef({ onOpen, onDismiss, intro });
  useLayoutEffect(() => { latest.current = { onOpen, onDismiss, intro }; });
  const actions = useMemo(() => ({
    open: () => latest.current.onOpen(),
    dismiss: () => latest.current.onDismiss?.(),
    voice: () => latest.current.intro?.startVoice(),
  }), []);
  const notice = !props.loading && suggestion?.id !== "ask" ? suggestion : null;
  return <CloudView {...props} actions={actions} introText={intro?.text}
    tipId={notice?.id} tipText={notice ? t(notice.text, notice.params) : undefined} />;
}

type ViewProps = Omit<CloudProps, "onOpen" | "onDismiss" | "intro" | "suggestion"> & {
  tipId?: string;
  tipText?: string;
  introText?: string;
  actions: { open(): void; dismiss(): void; voice(): void };
};

const CloudView = memo(function CloudView({
  children, goalProgress, greeting, localDate, headRef, expanded, activeCallLabel, blocked = false, inView = true,
  actions, tipId, tipText, introText,
}: ViewProps) {

  const { t, lang } = useI18n();
  const entrance = useHomeEntrance();
  const greetingRef = useRef<HTMLDivElement>(null);
  const date = localDate ? new Date(`${localDate}T00:00:00Z`) : null;
  const [introFinished, setIntroFinished] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const content = activeCallLabel ? { key: "call", kind: "call", text: activeCallLabel, action: t("Restaurar llamada"), open: actions.open }
    : introText && !introFinished ? { key: "intro", kind: "intro", text: introText, action: t("Hablar con Vita"), open: () => {
      setIntroFinished(true);
      actions.voice();
    } }
    : tipId && tipText ? { key: `${tipId}:${tipText}`, kind: "tip", text: tipText, action: undefined, open: actions.open }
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
    if (seenTipsThisSession.has(key)) return;
    const first = seenTipsThisSession.size === 0;
    seenTipsThisSession.add(key);
    if (first || tipHapticPlayedThisSession) return;
    tipHapticPlayedThisSession = true;
    light();
  }, [bubble.firstAppearance, key, persistent, t, tip, visibleText]);

  const dismissBubble = () => {
    bubble.hide();
    if (content?.kind === "intro") setIntroFinished(true);
    else actions.dismiss();
    greetingRef.current?.focus();
  };

  return (
    <>
      <div className="hm2-head-row" ref={headRef}>
        <div className="hm2-greeting-group" ref={greetingRef} tabIndex={-1}>
          {greeting ? <motion.h1 className="hm2-greeting" {...entrance.greeting}>{greeting}</motion.h1> : children}
        </div>
        {date && (
          <time className="hm2-home-date" dateTime={localDate}>
            <span>{date.toLocaleDateString(lang, { weekday: "long", timeZone: "UTC" })}</span>
            <strong>{date.toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" })}</strong>
          </time>
        )}
      </div>
      {goalProgress}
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
});
