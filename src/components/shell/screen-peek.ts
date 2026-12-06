import { createContext } from "react";
import type { Screen } from "../../types";

/**
 * Navegación de la pantalla que asoma detrás durante el gesto de volver.
 *
 * La barra común (`PatientMenu`) lee esto en vez del historial actual para
 * pintar el "volver" que tendrá la pantalla de destino, no el de la que se va.
 */
export type ScreenPeekNav = { canGoBack: boolean; backTarget: Screen };

export const ScreenPeekContext = createContext<ScreenPeekNav | null>(null);

/**
 * La pantalla aparece sin animación de entrada: la que asoma detrás del gesto
 * y la que la sustituye al completarlo ya están a la vista y no deben parpadear.
 */
export const InstantEnterContext = createContext(false);
