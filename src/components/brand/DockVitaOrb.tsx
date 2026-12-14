import { IonToast } from "@ionic/react";
import { light } from "../../services/haptics";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeOrb, snapOrb } from "./orb-position";
import { useI18n } from "../../i18n/I18nContext";
import { CompanionOrb, type VitaOrbState } from "./CompanionOrb";
import type { VitaPearlHandle } from "./vita-pearl/VitaPearl";

/** Punto de integración de ios-assistant. No inicia audio ni solicita permisos. */
export interface DockVitaOrbProps {
  state?: VitaOrbState;
  onPress?: () => void;
  onLongPress?: () => void;
}

const HOLD_MS = 500;
const SLOP = 10;

// Cada botón conserva su propio canvas. El piloto nunca escribe en orb-position.
const pearls = new WeakMap<HTMLElement, {
  working: (active: boolean) => void;
  press: () => void;
  release: (bounce: boolean) => void;
  celebrate: () => void;
}>();
export function dockPearl(button: HTMLElement) { return pearls.get(button); }

export const DockVitaOrb = memo(function DockVitaOrb({
  onPress, onLongPress, state, paused, expanded, activeCall,
}: DockVitaOrbProps & { paused: boolean; expanded: boolean; activeCall: boolean }) {
  const { t } = useI18n();
  const pearl = useRef<VitaPearlHandle>(null);
  const origin = useRef<{ x: number; y: number; id: number; time: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ bottom: number; min: number; max: number; top: number } | null>(null);
  const consumed = useRef(false);
  const [hint, setHint] = useState(false);
  const [working, setWorking] = useState(false);
  useLayoutEffect(() => {
    const node = button.current;
    if (!node) return;
    pearls.set(node, {
      working: setWorking,
      press: () => pearl.current?.press(),
      release: bounce => pearl.current?.release(bounce),
      celebrate: () => pearl.current?.celebrate(),
    });
    return () => { pearls.delete(node); };
  }, []);

  useEffect(() => {
    const node = button.current;
    if (paused || activeCall || !node?.closest('.patient-layout[data-patient-screen="home"]:not([inert])')) return;
    const timer = window.setTimeout(() => {
      try {
        const key = "vita.orb.hint.v1";
        if (localStorage.getItem(key) || document.hidden || document.querySelector("ion-modal.show-modal")) return;
        localStorage.setItem(key, "1");
        setHint(true);
      } catch { /* Sin persistencia no repetir la pista en cada visita. */ }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [paused, activeCall]);

  function finish(cancelled: boolean) {
    if (!origin.current) return;
    origin.current = null;
    drag.current = null;
    if (button.current) {
      delete button.current.dataset.pressed;
      delete button.current.dataset.dragging;
      button.current.style.removeProperty("transform");
    }
    if (cancelled) consumed.current = true;
    pearl.current?.release(!cancelled);
  }

  useLayoutEffect(() => {
    const node = button.current;
    if (!node) return;
    const layout = node.closest(".patient-layout");
    const page = layout?.querySelector(".patient-screen");
    const place = () => { if (!origin.current && !node.hasAttribute("data-piloting")) placeOrb(node); };
    // El portal sobrevive a la navegación. Medir la ruta al entrar y una vez
    // asentadas las inserciones de contenido, nunca al desplazar la página.
    let pending = 0;
    const settle = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(place, 350);
    };
    const changes = new MutationObserver(records => {
      if (records.some(record => record.target === layout)) {
        finish(true);
        place();
      } else if (records.some(record => record.target === node.parentElement)) {
        place();
      } else if (!records.some(record =>
        Array.from(record.addedNodes).concat(Array.from(record.removedNodes)).some(child => child.nodeType === Node.ELEMENT_NODE)
      )) return;
      settle();
    });
    if (layout) changes.observe(layout, { attributeFilter: ["data-patient-screen"] });
    if (node.parentElement) changes.observe(node.parentElement, { childList: true });
    if (page) {
      changes.observe(page, { childList: true, subtree: true });
      page.addEventListener("load", settle, true);
    }
    const cancel = () => finish(true);
    place();
    window.addEventListener("resize", place);
    document.addEventListener("visibilitychange", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      changes.disconnect();
      window.clearTimeout(pending);
      page?.removeEventListener("load", settle, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("visibilitychange", cancel);
      window.removeEventListener("blur", cancel);
    };
  }, []);
  useEffect(() => { if (paused) finish(true); }, [paused]);

  return (
    <>
    <button
      type="button"
      ref={button}
      className="hm2-dock-vita"
      onKeyDown={event => {
        if (event.key === "Enter" && event.shiftKey) {
          event.preventDefault();
          onLongPress?.();
        }
      }}
      aria-keyshortcuts="Shift+Enter"
      aria-label={t(activeCall ? "Restaurar llamada" : "Hablar con Vita")}
      aria-description={activeCall ? undefined : `${t("Tu Agente de Bienestar IA")}. ${t("Mantén pulsado para abrir el chat de Vita.")}`}
      aria-haspopup="dialog"
      aria-expanded={!activeCall && expanded}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.isPrimary === false) return;
        finish(true);
        consumed.current = false;
        origin.current = { x: event.clientX, y: event.clientY, id: event.pointerId, time: Date.now() };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const node = event.currentTarget;
        const box = node.getBoundingClientRect();
        const area = node.closest(".patient-layout")?.getBoundingClientRect() ?? box;
        const bottom = node.parentElement!.getBoundingClientRect().bottom;
        drag.current = { min: area.left - box.left, max: area.right - box.right,
          top: area.top - box.top, bottom: bottom - box.bottom };
        node.dataset.pressed = "true";
        light();
        if (hint) setHint(false);
        pearl.current?.press();
      }}
      onPointerMove={(event) => {
        const start = origin.current;
        if (!start || start.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const node = event.currentTarget;
        const limits = drag.current;
        if (!limits) return;
        if (!node.dataset.dragging) {
          if (Math.hypot(dx, dy) <= SLOP) return;
          consumed.current = true;
          delete node.dataset.pressed;
          node.dataset.dragging = "true";
        }
        const x = Math.max(limits.min, Math.min(dx, limits.max));
        const y = Math.max(limits.top, Math.min(dy, limits.bottom));
        node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }}
      onPointerUp={event => {
        if (event.pointerId !== origin.current?.id) return;
        // Resolver al soltar permite arrastrar tras una pausa sin abrir el chat.
        const start = origin.current;
        if (!start) return;
        const moved = consumed.current || Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP;
        const held = !moved && onLongPress && Date.now() - start.time >= HOLD_MS;
        if (moved) snapOrb(event.currentTarget, event.clientX, event.clientY);
        finish(Boolean(moved || held));
        if (held) onLongPress?.();
      }}
      onPointerCancel={() => finish(true)}
      onLostPointerCapture={() => finish(true)}
      onContextMenu={(event) => { if (onLongPress) event.preventDefault(); }}
      onClick={(event) => {
        const skip = consumed.current && event.detail !== 0;
        consumed.current = false;
        if (!skip) onPress?.();
      }}
    >
      <span className="hm2-dock-vita-art" aria-hidden="true">
        <CompanionOrb ref={pearl} state={working ? "thinking" : state} paused={paused} />
      </span>
      <span className="vita-orb-ai-label" aria-hidden="true">{t("IA")}</span>
    </button>
    {hint && <IonToast isOpen position="top" duration={6000}
      message={t("Toca a Vita para hablar o arrástrala a otro borde.")}
      buttons={[{ text: t("Entendido"), role: "cancel" }]}
      onDidDismiss={() => setHint(false)} />}
    </>
  );
});
