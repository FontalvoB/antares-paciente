import { createAnimation } from "@ionic/react";
import type { Animation } from "@ionic/react";
import { specDurations } from "../../design/motion";
import { cssSpring } from "../../design/spring-easing";
import type { SheetDetent, SheetMotion } from "./sheet-motion";

/**
 * Animaciones de entrada y salida que el `BottomSheet` (AWA-204) da a
 * `IonModal`.
 *
 * El recorrido de la superficie no es una Web Animation: lo mueve el spring
 * `sheet` de framer-motion en `SheetMotion`, para que la entrada, la salida y
 * los asentamientos tras arrastrar compartan el mismo valor en pantalla y
 * puedan interrumpirse. La animación que recibe Ionic solo marca la duración
 * (Ionic espera a que termine para emitir `didPresent`/`didDismiss`) y, con
 * reduced motion, hace el fundido de 200 ms en el sitio, sin desplazamiento.
 *
 * El fondo sigue la posición vía `--ia-sheet-progress` (ver `ia-native.css`).
 */
function parts(baseEl: HTMLElement) {
  const root = baseEl.shadowRoot ?? baseEl;
  return {
    backdrop: root.querySelector("ion-backdrop"),
    wrapper: root.querySelector(".modal-wrapper"),
    surface: baseEl.querySelector<HTMLElement>(".ia-sheet-surface"),
  };
}

/** Altura de la superficie, o la del wrapper si aún no tiene layout. */
function measure(baseEl: HTMLElement): number {
  const { wrapper, surface } = parts(baseEl);
  return surface?.offsetHeight || (wrapper as HTMLElement | null)?.offsetHeight || 0;
}

const BACKDROP_REST = "calc(var(--backdrop-opacity) * var(--ia-sheet-progress, 0))";

function timer(baseEl: HTMLElement, id: string, reduced: boolean): Animation {
  const { backdrop, wrapper } = parts(baseEl);
  const entering = id === "ia-sheet-enter";
  const animation = createAnimation(id).addElement(baseEl).easing("linear");
  if (reduced) {
    // Al entrar, `fill: none` devuelve el control al CSS al terminar, así el
    // fondo sigue después la posición del sheet.
    return animation
      .duration(specDurations.sheetReducedFade)
      .fill(entering ? "none" : "both")
      .addAnimation([
        createAnimation(`${id}-fade`)
          .addElement(wrapper as Element)
          .fromTo("opacity", entering ? 0 : 1, entering ? 1 : 0),
        createAnimation(`${id}-backdrop`)
          .addElement(backdrop as Element)
          .fromTo("opacity", entering ? 0 : BACKDROP_REST, entering ? BACKDROP_REST : 0),
      ]);
  }
  // Sin recorrido propio: solo dura lo que tarda el spring en reposar.
  return animation
    .duration(cssSpring("sheet").duration)
    .fill("none")
    .addAnimation(createAnimation(`${id}-hold`).addElement(wrapper as Element).fromTo("opacity", 1, 1));
}

export function sheetEnterAnimation(motion: SheetMotion, detent: SheetDetent, reduced: boolean) {
  return (baseEl: HTMLElement): Animation => {
    motion.setHeight(measure(baseEl));
    motion.enter(detent);
    return timer(baseEl, "ia-sheet-enter", reduced);
  };
}

export function sheetLeaveAnimation(motion: SheetMotion, reduced: boolean) {
  return (baseEl: HTMLElement): Animation => {
    motion.leave();
    return timer(baseEl, "ia-sheet-leave", reduced);
  };
}
