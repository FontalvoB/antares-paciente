import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

/** Tiempo de pulsación que abre la vista previa (iOS usa ~0,5 s). */
export const LONG_PRESS_MS = 450;
/** Un desplazamiento mayor es scroll, no una pulsación larga. */
const MOVE_TOLERANCE_PX = 8;

/**
 * "Mantener una capacidad = peek" (spec AWA-206). Devuelve los manejadores para
 * el elemento: la pulsación larga llama a `onLongPress` con el elemento y
 * anula el clic que llega al soltar; mover el dedo (scroll) la cancela. El menú
 * contextual (clic derecho, o pulsación larga en Android) también abre el peek.
 */
export function useLongPress(onLongPress: (target: HTMLElement) => void) {
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const latest = useRef(onLongPress);
  useEffect(() => {
    latest.current = onLongPress;
  });

  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    origin.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      fired.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
      const target = event.currentTarget;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        fired.current = true;
        origin.current = null;
        latest.current(target);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = origin.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
      if (fired.current) return;
      cancel();
      fired.current = true;
      latest.current(event.currentTarget);
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
