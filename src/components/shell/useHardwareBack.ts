import { useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/** Por debajo de overlays (100) y menú (99) de Ionic: ellos cierran primero. */
const PRIORITY = 10;

type BackEvent = CustomEvent<{
  register: (
    priority: number,
    handler: (processNext: () => void) => void,
  ) => void;
}>;

/**
 * Botón/gesto "atrás" de Android sobre el historial de pantallas.
 *
 * Ionic emite `ionBackButton` con prioridades; registramos nuestro manejador y
 * cedemos al siguiente (salida de la app) cuando no hay adónde volver.
 * Capacitor solo reenvía "atrás" al documento si hay un oyente de `backButton`,
 * por eso se registra uno vacío en nativo.
 */
export function useHardwareBack({
  canGoBack,
  onBack,
}: {
  canGoBack: boolean;
  onBack: () => void;
}) {
  const state = useRef({ canGoBack, onBack });
  state.current = { canGoBack, onBack };

  useEffect(() => {
    const onIonBack = (event: Event) => {
      (event as BackEvent).detail.register(PRIORITY, (processNext) => {
        if (state.current.canGoBack) state.current.onBack();
        else processNext();
      });
    };
    document.addEventListener("ionBackButton", onIonBack);
    const native = Capacitor.isNativePlatform()
      ? App.addListener("backButton", () => {
          /* reenvío al documento */
        }).catch(() => null)
      : null;
    return () => {
      document.removeEventListener("ionBackButton", onIonBack);
      void native?.then((handle) => handle?.remove());
    };
  }, []);
}
