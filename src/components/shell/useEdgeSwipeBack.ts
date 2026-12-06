import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { flushSync } from "react-dom";
import {
  lockDirection,
  shouldComplete,
  startsAtEdge,
  swipeProgress,
} from "./edge-swipe";
import type { SwipeLock } from "./edge-swipe";

const REDUCED = "(prefers-reduced-motion: reduce)";

const prefersReduced = () => Boolean(window.matchMedia?.(REDUCED).matches);

/** Duración en ms de un token `--motion-*` (0 si no existe o con movimiento reducido). */
const motionMs = (token: string) =>
  Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(token),
  ) || 0;

/**
 * Deslizar de izquierda a derecha desde el borde para volver (patrón iPhone).
 *
 * El panel completo (barra común incluida) sigue al dedo 1:1 y, detrás, el
 * escenario pinta la pantalla de destino (`onPeek`). Usa eventos táctiles
 * (siguen llegando aunque el contenido haga scroll) y solo bloquea el scroll
 * cuando el gesto ya es claramente horizontal. El progreso (0..1) se publica
 * en `progressHost` como `--edge-swipe` y `data-edge-swipe` para la sombra y el
 * velo. Solo se anima `transform`; con movimiento reducido no hay arrastre ni
 * animación: al soltar pasado el umbral se vuelve directamente.
 */
export function useEdgeSwipeBack(
  ref: RefObject<HTMLElement | null>,
  {
    enabled,
    onBack,
    onPeek,
    progressHost,
  }: {
    enabled: boolean;
    onBack: () => void;
    /** Monta (true) o retira (false) la pantalla de destino detrás del panel. */
    onPeek?: (visible: boolean) => void;
    /** Elemento donde se publican `--edge-swipe` y `data-edge-swipe`. */
    progressHost?: RefObject<HTMLElement | null>;
  },
) {
  const back = useRef(onBack);
  back.current = onBack;
  const peek = useRef(onPeek);
  peek.current = onPeek;

  useEffect(() => {
    const panel = ref.current;
    if (!panel || !enabled) return;
    const host = progressHost?.current ?? panel;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let lock: SwipeLock = "pending";
    let tracking = false;
    let peeking = false;
    let dx = 0;
    let finishTimer = 0;

    const setProgress = (progress: number, state: string) => {
      host.setAttribute("data-edge-swipe", state);
      host.style.setProperty("--edge-swipe", progress.toFixed(3));
    };

    const reset = () => {
      tracking = false;
      panel.style.removeProperty("transform");
      panel.style.removeProperty("transition");
      panel.style.removeProperty("will-change");
      host.style.removeProperty("--edge-swipe");
      host.removeAttribute("data-edge-swipe");
      if (peeking) {
        peeking = false;
        peek.current?.(false);
      }
    };

    // Vuelve con el destino ya montado y después suelta el panel: sin un
    // fotograma intermedio con la pantalla que se iba.
    const finishBack = () => {
      flushSync(() => back.current());
      reset();
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      window.clearTimeout(finishTimer);
      const touch = event.touches[0];
      const left = panel.getBoundingClientRect().left;
      if (!startsAtEdge(touch.clientX - left)) return;
      startX = touch.clientX;
      startY = touch.clientY;
      startT = event.timeStamp;
      lock = "pending";
      dx = 0;
      tracking = true;
    };

    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.touches[0];
      dx = touch.clientX - startX;
      lock = lockDirection(lock, dx, touch.clientY - startY);
      if (lock === "vertical") {
        reset();
        return;
      }
      if (lock !== "horizontal") return;
      // El gesto es nuestro: el contenido no debe hacer scroll mientras tanto.
      if (event.cancelable) event.preventDefault();
      if (prefersReduced()) return;
      if (!peeking) {
        peeking = true;
        peek.current?.(true);
      }
      const offset = Math.max(0, dx);
      setProgress(swipeProgress(offset, panel.clientWidth), "dragging");
      panel.style.willChange = "transform";
      panel.style.transition = "none";
      panel.style.transform = `translate3d(${Math.round(offset)}px, 0, 0)`;
    };

    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      const width = panel.clientWidth;
      const complete =
        lock === "horizontal" &&
        shouldComplete(dx, event.timeStamp - startT, width);
      tracking = false;
      if (prefersReduced() || lock !== "horizontal") {
        if (complete) finishBack();
        else reset();
        return;
      }
      // Completa saliendo (ease-in) o regresa a su sitio (ease-out).
      const token = complete ? "--motion-base" : "--motion-fast";
      panel.style.transition = complete
        ? "transform var(--motion-base) var(--motion-ease-in)"
        : "transform var(--motion-fast) var(--motion-ease-out)";
      panel.style.transform = complete
        ? `translate3d(${width}px, 0, 0)`
        : "translate3d(0, 0, 0)";
      setProgress(complete ? 1 : 0, complete ? "completing" : "cancelling");
      finishTimer = window.setTimeout(
        complete ? finishBack : reset,
        motionMs(token),
      );
    };

    const onCancel = () => {
      if (tracking) reset();
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd, { passive: true });
    panel.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.clearTimeout(finishTimer);
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onCancel);
      reset();
    };
  }, [ref, enabled, progressHost]);
}
