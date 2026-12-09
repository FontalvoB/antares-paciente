import type { KeyboardEvent } from "react";

/**
 * Teclado de un grupo de radios (WAI-ARIA radiogroup): flechas, Inicio y Fin
 * mueven el foco y seleccionan. Devuelve el índice destino o `null`.
 */
export function radioKeyTarget(event: KeyboardEvent, index: number, count: number): number | null {
  switch (event.key) {
    case "ArrowRight":
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** Enfoca el radio `index` dentro del mismo grupo que `from`. */
export function focusRadio(from: Element, index: number): void {
  const group = from.closest("[role='radiogroup']");
  const radios = group?.querySelectorAll<HTMLElement>("[role='radio']");
  radios?.[index]?.focus();
}
