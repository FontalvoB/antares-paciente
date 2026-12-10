import { createContext } from "react";

/** Expone la fila de la campana para presentar un aviso sin anidarlo en el botón. */
export const NotificationAnchor = createContext<((anchor: HTMLElement | null) => void) | null>(null);
