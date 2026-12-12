import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Capacitor } from "@capacitor/core";
import { requireLegalConsent } from "../../../utils/legalConsents";
import { startDictation } from "./dictation";
import { setQuickActive } from "./quick-store";

interface Hold {
  pointer: number;
  timer: number;
  controller: AbortController;
  stop?: () => void;
  text: string;
  listening: boolean;
}

/** Pulsación corta = llamada. Al soltar un dictado se envía solo su transcripción.
 * Cancelar, ocultar la app o cambiar de conversación descarta el audio pendiente. */
export function useHoldDictation(scope: string, lang: "es" | "en", enabled: boolean,
  send: (text: string) => void, failed: () => void) {
  const [preview, setPreview] = useState<string | null>(null);
  const session = useRef<Hold | null>(null);
  const suppressClick = useRef(false);
  const callbacks = useRef({ send, failed, enabled });
  callbacks.current = { send, failed, enabled };
  const stop = () => {
    const hold = session.current;
    if (!hold) return;
    session.current = null;
    window.clearTimeout(hold.timer);
    hold.controller.abort();
    hold.stop?.();
    if (hold.listening) setQuickActive(false);
    setPreview(null);
  };
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); stop(); };
  }, [scope, lang, enabled]);

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary || event.button !== 0 || session.current) return;
      suppressClick.current = false;
      if (!enabled || Capacitor.getPlatform() !== "ios") return;
      const hold: Hold = { pointer: event.pointerId, controller: new AbortController(), timer: 0, text: "", listening: false };
      session.current = hold;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const fail = () => {
        if (session.current !== hold) return;
        stop();
        callbacks.current.failed();
      };
      hold.timer = window.setTimeout(() => {
        suppressClick.current = true;
        hold.listening = true;
        setQuickActive(true);
        setPreview("");
        void requireLegalConsent("voice", lang, hold.controller.signal).then(() => {
          if (session.current !== hold) return;
          hold.stop = startDictation(lang, value => {
            if (session.current !== hold) return;
            hold.text = value;
            setPreview(value);
          }, () => {}, fail);
        }).catch(fail);
      }, 350);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const hold = session.current;
      if (!hold || hold.pointer !== event.pointerId) return;
      stop();
      if (!hold.listening || !callbacks.current.enabled || document.hidden) return;
      if (hold.text.trim()) callbacks.current.send(hold.text.trim());
      else if (hold.stop) callbacks.current.failed();
    },
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onContextMenu(event: MouseEvent) { if (session.current) event.preventDefault(); },
    onClickCapture(event: MouseEvent) {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
  return { preview, handlers };
}
