import { createContext } from "react";

/** Permite anclar avisos al dock sin modificar la interacción del orbe de Vita. */
export const NotificationAnchor = createContext<((anchor: HTMLElement | null) => void) | null>(null);
