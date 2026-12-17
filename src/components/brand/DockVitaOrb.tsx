import { IonIcon, IonToast } from "@ionic/react";
import { mic } from "ionicons/icons";
import { light } from "../../services/haptics";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { orbBounds, placeOrb, snapOrb } from "./orb-position";
import { useI18n } from "../../i18n/I18nContext";
import { CompanionOrb, type VitaOrbState } from "./CompanionOrb";
import type { VitaPearlHandle } from "./vita-pearl/VitaPearl";

/** Punto de integración de ios-assistant. No inicia audio ni solicita permisos. */
export interface DockVitaOrbProps {
  state?: VitaOrbState;
  onPress?: () => void;
  onLongPress?: () => void;
  /** AWA-242: «Hey Vita» tiene el micrófono abierto. */
  listening?: boolean;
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
  onPress, onLongPress, state, paused, expanded, activeCall, listening,
}: DockVitaOrbProps & { paused: boolean; expanded: boolean; activeCall: boolean }) {
  const { t } = useI18n();
  const pearl = useRef<VitaPearlHandle>(null);
  const origin = useRef<{ x: number; y: number; id: number; time: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ bottom: number; min: number; max: number; top: number } | null>(null);
  const consumed = useRef(false);
  const sample = useRef({ x:0, y:0, time:0, vx:0, vy:0 });
  const glide = useRef<Animation | null>(null);
  const grid = useRef(0);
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
      aria-description={activeCall ? undefined : [t("Tu Agente de Bienestar IA"),
        listening && t("Escuchando «Hey Vita»"), t("Mantén pulsado para abrir el chat de Vita.")].filter(Boolean).join(". ")}
      aria-haspopup="dialog"
      aria-expanded={!activeCall && expanded}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.isPrimary === false) return;
        glide.current?.cancel();
        sample.current = { x:event.clientX, y:event.clientY, time:event.timeStamp, vx:0, vy:0 };
        finish(true);
        consumed.current = false;
        origin.current = { x: event.clientX, y: event.clientY, id: event.pointerId, time: Date.now() };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const node = event.currentTarget;
        const box = node.getBoundingClientRect();
        const area = orbBounds(node);
        drag.current = area ? { min: area.left - box.left, max: area.left + area.width - box.left,
          top: area.top - box.top, bottom: area.top + area.height - box.top }
          : {min:0,max:0,top:0,bottom:0};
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
        const prev = sample.current;
        const elapsed = Math.max(8,event.timeStamp-prev.time);
        sample.current = {x:event.clientX,y:event.clientY,time:event.timeStamp,
          vx:(event.clientX-prev.x)/elapsed,vy:(event.clientY-prev.y)/elapsed};
        node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }}
      onPointerUp={event => {
        if (event.pointerId !== origin.current?.id) return;
        // Resolver al soltar permite arrastrar tras una pausa sin abrir el chat.
        const start = origin.current;
        if (!start) return;
        const moved = consumed.current || Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP;
        const held = !moved && onLongPress && Date.now() - start.time >= HOLD_MS;
        const node = event.currentTarget;
        const before = node.getBoundingClientRect();
        const animate = moved && !!node.animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (moved) {
          const v = sample.current;
          const drift = (speed:number) => animate && event.timeStamp-v.time < 70
            ? Math.max(-42,Math.min(42,speed*55)) : 0;
          snapOrb(node, (before.width ? before.left + before.width/2 : event.clientX) + drift(v.vx),
            (before.height ? before.top + before.height/2 : event.clientY) + drift(v.vy));
        }
        finish(Boolean(moved || held));
        if (animate) {
          const after = node.getBoundingClientRect();
          glide.current = node.animate([
            {transform:`translate(${before.left-after.left}px,${before.top-after.top}px)`},
            {transform:"scale(.96)",offset:.74},{transform:"none"},
          ],{duration:240,easing:"cubic-bezier(.2,.7,.25,1)"});
        }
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
      {listening && !activeCall && <span className="vita-wake-badge" aria-hidden="true"><IonIcon icon={mic} /></span>}
    </button>
    {!working && <button type="button" className="vita-move-access" data-vita-block onClick={() => {
      const node = button.current;
      const area = node && orbBounds(node);
      if (!node || !area || node.hasAttribute("data-piloting")) return;
      const i = grid.current++ % 9;
      snapOrb(node,area.left + node.offsetHeight/2 + i%3 * area.width/2,
        area.top + node.offsetHeight/2 + Math.floor(i/3) * area.height/2);
      light();
    }}>{t("Mover Vita")}</button>}
    {hint && <IonToast isOpen position="top" duration={6000}
      message={t("Toca a Vita para hablar o arrástrala donde prefieras.")}
      buttons={[{ text: t("Entendido"), role: "cancel" }]}
      onDidDismiss={() => setHint(false)} />}
    </>
  );
});
