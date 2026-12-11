import type { Screen } from "../types";

/**
 * Pila de historial sobre la máquina de estados de pantallas (aw-ux-base).
 *
 * La app navega con `setScreen`, sin router. Esta pila añade "volver a donde
 * estaba" sin cambiar ese contrato: es pura y la usa `AppContext`.
 */

/** Pantalla raíz: llegar a ella vacía el historial. */
export const ROOT_SCREEN: Screen = "home";

/** Límite de entradas para que un bucle de navegación no crezca sin fin. */
export const MAX_BACK_STACK = 20;

/**
 * Destinos de la barra inferior (`AppDock`), en su orden visual. Son
 * pestañas hermanas: ninguna es hija de otra.
 */
export const TAB_SCREENS = [
  "home",
  "wellness-diet",
  "wellness-exercise",
  "prof",
] as const satisfies readonly Screen[];

/** Destino de la barra inferior. */
export type TabScreen = (typeof TAB_SCREENS)[number];

/** `screen` es un destino de la barra inferior. */
export function isTabScreen(screen: Screen): screen is TabScreen {
  return (TAB_SCREENS as readonly Screen[]).includes(screen);
}

/**
 * Calcula la pila tras navegar de `from` a `to`.
 *
 * - Ir a la raíz vacía la pila.
 * - Ir de una pestaña de la barra a otra pestaña reinicia la pila a la raíz:
 *   las pestañas son hermanas, así que «volver» desde una lleva a Inicio y
 *   nunca a la pestaña anterior.
 * - Ir a la pantalla de arriba de la pila (un "Volver" explícito al origen)
 *   desapila en lugar de apilar, para no crear ciclos A→B→A→B.
 * - Navegar a la misma pantalla no cambia nada.
 */
export function pushScreen(
  stack: readonly Screen[],
  from: Screen,
  to: Screen,
): Screen[] {
  if (to === from) return [...stack];
  if (to === ROOT_SCREEN) return [];
  if (isTabScreen(from) && isTabScreen(to)) return [ROOT_SCREEN];
  if (stack.at(-1) === to) return stack.slice(0, -1);
  const next = [...stack, from];
  return next.length > MAX_BACK_STACK
    ? next.slice(next.length - MAX_BACK_STACK)
    : next;
}

/** Destino de "volver" y pila restante. Sin historial, se vuelve a la raíz. */
export function popScreen(stack: readonly Screen[]): {
  target: Screen;
  stack: Screen[];
} {
  if (stack.length === 0) return { target: ROOT_SCREEN, stack: [] };
  return { target: stack[stack.length - 1], stack: stack.slice(0, -1) };
}

/** Hay adónde volver desde `current` (la raíz nunca muestra "volver"). */
export function canGoBackFrom(current: Screen): boolean {
  return current !== ROOT_SCREEN;
}
