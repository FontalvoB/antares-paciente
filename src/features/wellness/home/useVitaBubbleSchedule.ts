import { useCallback, useEffect, useRef, useState } from "react";

export const BUBBLE_TIMING = {
  firstDelayMs: 1200,
  visibleMs: 7000,
  introVisibleMs: 9000,
  newTipDelayMs: 800,
  repeatMs: 5 * 60_000,
  resumeMinMs: 2500,
  maxAutoShowsPerTip: 3,
} as const;

const shownThisSession = new Map<string, { count: number; at: number }>();

export function useVitaBubbleSchedule({
  contentKey, persistent, blocked, inView, visibleMs, onExpire,
}: {
  contentKey: string | null;
  persistent: boolean;
  blocked: boolean;
  inView: boolean;
  visibleMs: number;
  onExpire?: () => void;
}) {
  const [shown, setShown] = useState<{ key: string; first: boolean } | null>(null);
  const [hidden, setHidden] = useState(() => document.hidden);
  const hasScheduled = useRef(false);
  const wasBlocked = useRef(false);
  const introShown = useRef<{ count: number; at: number }>(null);
  const controls = useRef<{ hold: (on: boolean) => void; hide: () => void }>(null);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    setShown(null);
    if (blocked || !inView || hidden || persistent) {
      wasBlocked.current = true;
      return;
    }
    if (!contentKey) return;

    const key = contentKey;
    const intro = key === "intro";
    let showTimer: number | undefined;
    let hideTimer: number | undefined;
    let deadline = 0;
    let remaining = 0;
    let holding = false;
    let visible = false;
    let dismissed = false;

    const getSeen = () => intro ? introShown.current : shownThisSession.get(key);
    const countShow = () => {
      const count = (getSeen()?.count ?? 0) + 1;
      const entry = { count, at: Date.now() };
      if (intro) introShown.current = entry;
      else shownThisSession.set(key, entry);
      return count === 1;
    };

    const scheduleShow = (delay: number) => {
      showTimer = window.setTimeout(() => {
        if (dismissed || document.hidden) return;
        visible = true;
        setShown({ key, first: countShow() });
        scheduleHide(visibleMs);
      }, delay);
    };
    const scheduleHide = (delay: number) => {
      deadline = Date.now() + delay;
      hideTimer = window.setTimeout(() => {
        visible = false;
        setShown(null);
        if (intro) expire.current?.();
        else if ((getSeen()?.count ?? 0) < BUBBLE_TIMING.maxAutoShowsPerTip)
          scheduleShow(Math.max(0, getSeen()!.at + BUBBLE_TIMING.repeatMs - Date.now()));
      }, delay);
    };

    const seen = getSeen();
    if ((seen?.count ?? 0) < BUBBLE_TIMING.maxAutoShowsPerTip) {
      const minDelay = !hasScheduled.current || wasBlocked.current || intro
        ? BUBBLE_TIMING.firstDelayMs : BUBBLE_TIMING.newTipDelayMs;
      // La intro interrumpida vuelve al reanudar, sin esperar cinco minutos.
      scheduleShow(seen && !intro ? Math.max(minDelay, seen.at + BUBBLE_TIMING.repeatMs - Date.now()) : minDelay);
      hasScheduled.current = true;
    }
    wasBlocked.current = false;
    controls.current = {
      hold(on) {
        if (!visible || holding === on) return;
        holding = on;
        if (on) {
          window.clearTimeout(hideTimer);
          remaining = Math.max(0, deadline - Date.now());
        } else {
          scheduleHide(Math.max(remaining, BUBBLE_TIMING.resumeMinMs));
        }
      },
      hide() {
        if (dismissed) return;
        dismissed = true;
        if (!visible) countShow();
        visible = false;
        window.clearTimeout(showTimer);
        window.clearTimeout(hideTimer);
        setShown(null);
      },
    };
    return () => {
      controls.current = null;
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [blocked, contentKey, hidden, inView, persistent, visibleMs]);

  const eligible = !blocked && inView && !hidden && Boolean(contentKey) && shown?.key === contentKey;
  return {
    visible: persistent || eligible,
    firstAppearance: eligible && Boolean(shown?.first),
    hold: useCallback((on: boolean) => controls.current?.hold(on), []),
    hide: useCallback(() => controls.current?.hide(), []),
  };
}
