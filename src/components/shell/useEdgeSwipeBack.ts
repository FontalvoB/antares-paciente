import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import {
  lockDirection,
  shouldComplete,
  startsAtEdge,
  swipeProgress,
} from "./edge-swipe";
import type { SwipeLock } from "./edge-swipe";

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * Deslizar de izquierda a derecha desde el borde para volver (patrón iPhone).
 *
 * Usa eventos táctiles (siguen llegando aunque el contenedor haga scroll) y
 * solo bloquea el scroll vertical cuando el gesto ya es claramente horizontal.
 * Mientras se arrastra, la página se traslada con `transform` y el layout
 * publica `--edge-swipe` (0..1) para el indicador. Sin animar layout.
 */
export function useEdgeSwipeBack(
  ref: RefObject<HTMLElement | null>,
  {
    enabled,
    onBack,
    indicatorHost,
  }: {
    enabled: boolean;
    onBack: () => void;
    /** Elemento donde se publica `--edge-swipe` y `data-edge-swipe`. */
    indicatorHost?: RefObject<HTMLElement | null>;
  },
) {
  const back = useRef(onBack);
  back.current = onBack;

  useEffect(() => {
    const page = ref.current;
    if (!page || !enabled) return;
    const host = indicatorHost?.current ?? page;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let lock: SwipeLock = "pending";
    let tracking = false;
    let dx = 0;
    let finishTimer = 0;

    const reset = () => {
      tracking = false;
      page.style.removeProperty("transform");
      page.style.removeProperty("transition");
      page.style.removeProperty("will-change");
      host.style.removeProperty("--edge-swipe");
      host.removeAttribute("data-edge-swipe");
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      const left = page.getBoundingClientRect().left;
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
      const width = page.clientWidth;
      const progress = swipeProgress(dx, width);
      host.setAttribute("data-edge-swipe", "dragging");
      host.style.setProperty("--edge-swipe", progress.toFixed(3));
      if (!window.matchMedia?.(REDUCED).matches) {
        page.style.willChange = "transform";
        page.style.transition = "none";
        page.style.transform = `translate3d(${Math.round(Math.max(0, dx) * 0.9)}px, 0, 0)`;
      }
    };

    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      const width = page.clientWidth;
      const complete =
        lock === "horizontal" &&
        shouldComplete(dx, event.timeStamp - startT, width);
      tracking = false;
      if (window.matchMedia?.(REDUCED).matches) {
        reset();
        if (complete) back.current();
        return;
      }
      // Completa saliendo (ease-in) o regresa a su sitio (ease-out).
      page.style.transition = complete
        ? "transform var(--motion-base) var(--motion-ease-in), opacity var(--motion-base) var(--motion-ease-in)"
        : "transform var(--motion-fast) var(--motion-ease-out)";
      page.style.transform = complete
        ? `translate3d(${width}px, 0, 0)`
        : "translate3d(0, 0, 0)";
      host.setAttribute(
        "data-edge-swipe",
        complete ? "completing" : "cancelling",
      );
      const duration =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            complete ? "--motion-base" : "--motion-fast",
          ),
        ) || 0;
      window.clearTimeout(finishTimer);
      finishTimer = window.setTimeout(() => {
        reset();
        if (complete) back.current();
      }, duration);
    };

    const onCancel = () => {
      if (tracking) reset();
    };

    page.addEventListener("touchstart", onStart, { passive: true });
    page.addEventListener("touchmove", onMove, { passive: false });
    page.addEventListener("touchend", onEnd, { passive: true });
    page.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.clearTimeout(finishTimer);
      page.removeEventListener("touchstart", onStart);
      page.removeEventListener("touchmove", onMove);
      page.removeEventListener("touchend", onEnd);
      page.removeEventListener("touchcancel", onCancel);
      reset();
    };
  }, [ref, enabled, indicatorHost]);
}
