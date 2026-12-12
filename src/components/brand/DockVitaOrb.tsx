import { IonToast } from "@ionic/react";
import { light } from "../../services/haptics";
import { useEffect, useRef, useState } from "react";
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

export function DockVitaOrb({
  onPress, onLongPress, state, paused, expanded, activeCall,
}: DockVitaOrbProps & { paused: boolean; expanded: boolean; activeCall: boolean }) {
  const { t } = useI18n();
  const pearl = useRef<VitaPearlHandle>(null);
  const origin = useRef<{ x: number; y: number; id: number; time: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ bottom: number; min: number; max: number; top: number } | null>(null);
  const consumed = useRef(false);
  const [hint, setHint] = useState(false);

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

  useEffect(() => {
    const node = button.current;
    const page = node?.closest(".patient-layout")?.querySelector(".patient-screen");
    if (!node || !page) return;
    // Un solo cálculo después del desplazamiento, incluso dentro de IonContent.
    let timer = 0;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!origin.current && node.isConnected) placeOrb(node);
      }, 110);
    };
    const content = page.querySelector("ion-content")?.shadowRoot;
    content?.addEventListener("scroll", settle, true);
    settle();
    const changes = new MutationObserver(settle);
    if (page) changes.observe(page, { childList: true, subtree: true, characterData: true });
    page?.addEventListener("scroll", settle, true);
    page?.addEventListener("ionScrollStart", settle);
    window.addEventListener("resize", settle);
    const cancel = () => finish(true);
    document.addEventListener("visibilitychange", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      changes.disconnect();
      content?.removeEventListener("scroll", settle, true);
      window.clearTimeout(timer);
      page?.removeEventListener("scroll", settle, true);
      page?.removeEventListener("ionScrollStart", settle);
      window.removeEventListener("resize", settle);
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
      aria-description={activeCall ? undefined : t("Mantén pulsado para abrir el chat de Vita.")}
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
        <CompanionOrb ref={pearl} state={state} paused={paused} />
      </span>
    </button>
    {hint && <IonToast isOpen position="top" duration={6000}
      message={t("Toca a Vita para hablar o arrástrala a otro borde.")}
      buttons={[{ text: t("Entendido"), role: "cancel" }]}
      onDidDismiss={() => setHint(false)} />}
    </>
  );
}
