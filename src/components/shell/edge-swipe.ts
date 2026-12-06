/**
 * Reglas del gesto "deslizar desde el borde para volver" (patrón iPhone).
 * Puras para poder probarlas sin DOM; las aplica `useEdgeSwipeBack`.
 */

/** Franja del borde izquierdo (px) donde puede empezar el gesto. */
export const EDGE_ZONE = 20;
/** Desplazamiento mínimo antes de decidir la dirección. */
const LOCK_DISTANCE = 10;
/** Fracción del ancho que completa el gesto al soltar. */
const COMPLETE_RATIO = 0.35;
/** Velocidad (px/ms) que completa un gesto corto pero decidido. */
const FLING_VELOCITY = 0.5;
const FLING_MIN_DISTANCE = 40;

export type SwipeLock = "pending" | "horizontal" | "vertical";

/** El gesto solo nace en la franja del borde izquierdo. */
export function startsAtEdge(x: number): boolean {
  return x >= 0 && x <= EDGE_ZONE;
}

/** Decide la dirección del gesto una vez superado el umbral. */
export function lockDirection(
  lock: SwipeLock,
  dx: number,
  dy: number,
): SwipeLock {
  if (lock !== "pending") return lock;
  if (Math.hypot(dx, dy) < LOCK_DISTANCE) return "pending";
  return dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2
    ? "horizontal"
    : "vertical";
}

/** Progreso visual 0..1 del arrastre horizontal. */
export function swipeProgress(dx: number, width: number): number {
  if (width <= 0) return 0;
  return Math.min(1, Math.max(0, dx / width));
}

/** Al soltar: ¿se completa el "volver"? */
export function shouldComplete(
  dx: number,
  elapsedMs: number,
  width: number,
): boolean {
  if (dx <= 0 || width <= 0) return false;
  if (dx >= width * COMPLETE_RATIO) return true;
  return (
    dx >= FLING_MIN_DISTANCE && dx / Math.max(elapsedMs, 1) >= FLING_VELOCITY
  );
}
