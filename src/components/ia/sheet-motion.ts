import { animate, motionValue } from "framer-motion";
import type { AnimationPlaybackControls, MotionValue } from "framer-motion";
import { springs } from "../../design/motion";

/**
 * Física del `BottomSheet` (AWA-204, "Sheets: resultado, detalle, cambio":
 * spring 0.9 · 0.35, detents medium y large, hereda velocidad; regla general:
 * todo gesto interrumpible desde el valor en pantalla).
 *
 * El sheet nativo de Ionic 8 no lo permite: al soltar elige el detent solo por
 * la posición, asienta con 500 ms fijos y desactiva el gesto hasta terminar.
 * Por eso la posición vive aquí, en un `MotionValue` de framer-motion:
 *
 * - `offset` es el desplazamiento hacia abajo, en px, de la superficie del
 *   sheet respecto a su altura completa (0 = large, `height` = cerrado).
 * - Al soltar, el destino sale de proyectar la velocidad (deceleración normal
 *   de UIScrollView) y el spring `sheet` arranca con esa misma velocidad.
 * - Tocar o arrastrar mientras se asienta detiene el spring en el valor en
 *   pantalla; un toque sin arrastre retoma el asentamiento.
 * - Con reduced motion no hay recorrido extra: al soltar el sheet queda en el
 *   detent sin animar el trayecto, y abrir/cerrar es el fundido de 200 ms.
 */
export type SheetDetent = "medium" | "large";
export type SheetTarget = SheetDetent | "dismiss";

/** Fracción visible de la altura completa en cada detent (como los breakpoints de Ionic). */
export const DETENT_FRACTION: Record<SheetDetent, number> = { medium: 0.5, large: 1 };

/** Desplazamiento en px del detent para una superficie de `height` px. */
export function detentOffset(detent: SheetDetent, height: number): number {
  return height * (1 - DETENT_FRACTION[detent]);
}

/**
 * Cuánto sube el pie fijo dentro de la superficie para quedar sobre el borde
 * inferior de la pantalla. La superficie mide la altura de large y se desplaza
 * con `transform`, así que en medium su parte baja (y el pie) queda fuera.
 * Acompaña al desplazamiento hasta el detent menor; por debajo, el pie baja
 * con el sheet al cerrarse. En large vale 0: la geometría no cambia.
 */
export function footerLift(offset: number, height: number, detents: readonly SheetDetent[]): number {
  const smallest = detents.length ? detentOffset(detents[0], height) : 0;
  return Math.min(Math.max(offset, 0), smallest);
}

/** Deceleración normal de UIScrollView (Apple, "Designing Fluid Interfaces"). */
const DECELERATION_RATE = 0.998;

/** Dónde acabaría el sheet si siguiera con la velocidad de salida (px/s). */
export function projectOffset(offset: number, velocity: number): number {
  return offset + ((velocity / 1000) * DECELERATION_RATE) / (1 - DECELERATION_RATE);
}

/** Detent (o cierre) más cercano a la posición proyectada al soltar. */
export function releaseTarget(
  offset: number,
  velocity: number,
  height: number,
  detents: readonly SheetDetent[],
): SheetTarget {
  const projected = projectOffset(offset, velocity);
  const candidates: [SheetTarget, number][] = [
    ...detents.map((detent): [SheetTarget, number] => [detent, detentOffset(detent, height)]),
    ["dismiss", height],
  ];
  return candidates.reduce((best, next) =>
    Math.abs(next[1] - projected) < Math.abs(best[1] - projected) ? next : best,
  )[0];
}

/**
 * Por encima de large el arrastre cede con resistencia (rubber-band de iOS),
 * y por debajo no pasa de cerrado.
 */
export function dragOffset(raw: number, height: number): number {
  if (raw >= 0) return Math.min(raw, height);
  if (height <= 0) return 0;
  const pull = -raw;
  return -(1 - 1 / ((pull * 0.55) / height + 1)) * height;
}

/** Ventana de muestras para la velocidad de salida (ms). */
const VELOCITY_WINDOW = 100;
/**
 * Sin movimiento en este tiempo antes de soltar, el dedo estaba quieto (ms).
 * Es el mismo corte que usa Ionic para considerar continuo un movimiento.
 */
const STILL_AFTER = 100;

export interface DragSample {
  /** ms, mismo reloj que `event.timeStamp`. */
  t: number;
  y: number;
}

/**
 * Velocidad de salida en px/s a partir de las últimas muestras del arrastre.
 *
 * No se usa `velocityY` del gesto de Ionic: solo se actualiza con movimientos
 * separados menos de 100 ms, así que arrastrar, parar y soltar conserva la
 * velocidad de antes de parar. Un dedo quieto no emite movimientos: si el
 * último es anterior a `STILL_AFTER`, la velocidad es 0.
 */
export function releaseVelocity(samples: readonly DragSample[], releaseTime: number): number {
  const last = samples[samples.length - 1];
  if (!last || releaseTime - last.t > STILL_AFTER) return 0;
  const recent = samples.filter((sample) => sample.t >= last.t - VELOCITY_WINDOW);
  const first = recent[0];
  const dt = last.t - first.t;
  return dt > 0 ? ((last.y - first.y) / dt) * 1000 : 0;
}

/** Progreso visible (0 cerrado, 1 large) para la opacidad del fondo. */
export function sheetProgress(offset: number, height: number): number {
  if (height <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - offset / height));
}

export interface SheetMotionOptions {
  detents: () => readonly SheetDetent[];
  reducedMotion: () => boolean;
  /** Pide a Ionic el cierre (fondo, Escape y botón usan el mismo camino). */
  requestDismiss: () => void;
  /** El sheet cambió de detent de destino. */
  onDetentChange?: (detent: SheetDetent, height: number) => void;
  /** Se soltó un arrastre (un haptic por evento). */
  onRelease?: () => void;
}

export interface SheetMotion {
  offset: MotionValue<number>;
  readonly detent: SheetDetent;
  readonly height: number;
  readonly dragging: boolean;
  /** Hay un spring en curso. */
  isSettling(): boolean;
  setHeight(height: number): void;
  enter(detent: SheetDetent): void;
  /** Cierre pedido por Ionic: continúa uno en curso o baja con el spring. */
  leave(): void;
  /** Dedo abajo: detiene el spring en el valor en pantalla. */
  interrupt(): void;
  /** Dedo arriba sin arrastre: retoma el asentamiento detenido. */
  resume(): void;
  startDrag(): void;
  /** `time` en ms con el reloj de `event.timeStamp`. */
  drag(deltaY: number, time?: number): void;
  /**
   * Suelta en `time`. `deltaY` es la posición del evento final: Ionic entrega
   * `onMove` una vez por frame, así que con frames lentos los últimos
   * movimientos solo llegan con el evento de soltar.
   */
  release(time?: number, deltaY?: number): void;
  settleTo(target: SheetTarget, velocity?: number): void;
  /** Botón del asa: alterna entre los detents disponibles. */
  cycle(): void;
}

/**
 * Posición antes de la primera entrada: fuera de pantalla. React monta el
 * contenido del modal un frame antes de que Ionic llame a la animación de
 * entrada; con 0 se vería ese frame ya en large.
 */
const PARKED = 100_000;

export function createSheetMotion(options: SheetMotionOptions): SheetMotion {
  const offset = motionValue(PARKED);
  let height = 0;
  let detent: SheetDetent = "large";
  let settle: AnimationPlaybackControls | undefined;
  let settling = false;
  let interrupted = false;
  let dragging = false;
  let dismissing = false;
  let entered = false;
  let dragStart = 0;
  let samples: DragSample[] = [];

  const stop = () => {
    settle?.stop();
    settle = undefined;
    settling = false;
  };

  const run = (to: number, velocity: number, done?: () => void) => {
    stop();
    settling = true;
    const controls = animate(offset, to, { ...springs.sheet, velocity });
    settle = controls;
    void controls.finished.then(() => {
      if (settle !== controls) return;
      settle = undefined;
      settling = false;
      done?.();
    });
  };

  const setDetent = (next: SheetDetent) => {
    detent = next;
    options.onDetentChange?.(next, height);
  };

  const api: SheetMotion = {
    offset,
    get detent() {
      return detent;
    },
    get height() {
      return height;
    },
    get dragging() {
      return dragging;
    },
    isSettling: () => settling,
    setHeight(next) {
      if (next === height) return;
      height = next;
      // Rotación o cambio de viewport: el detent se recoloca sin animar.
      if (entered && !dragging && !settling && !interrupted && !dismissing) offset.jump(detentOffset(detent, height));
    },
    enter(initial) {
      entered = true;
      dismissing = false;
      interrupted = false;
      dragging = false;
      setDetent(initial);
      const rest = detentOffset(initial, height);
      if (options.reducedMotion()) {
        stop();
        offset.jump(rest);
        return;
      }
      offset.jump(height);
      run(rest, 0);
    },
    leave() {
      if (dismissing && settling) return;
      dismissing = true;
      interrupted = false;
      dragging = false;
      if (options.reducedMotion()) {
        stop();
        return;
      }
      run(height, 0);
    },
    interrupt() {
      if (!settling || dismissing) return;
      stop();
      interrupted = true;
    },
    resume() {
      if (!interrupted || dragging) return;
      interrupted = false;
      api.settleTo(detent, 0);
    },
    startDrag() {
      if (dismissing) return;
      stop();
      interrupted = false;
      dragging = true;
      dragStart = offset.get();
      samples = [];
    },
    drag(deltaY, time = performance.now()) {
      if (!dragging) return;
      samples.push({ t: time, y: deltaY });
      if (samples.length > 32) samples = samples.slice(-16);
      offset.set(dragOffset(dragStart + deltaY, height));
    },
    release(time = performance.now(), deltaY) {
      if (!dragging) return;
      const last = samples[samples.length - 1];
      // Solo si el dedo llegó más lejos: un dedo quieto no añade muestra y su
      // velocidad sigue siendo 0.
      if (deltaY !== undefined && (!last || deltaY !== last.y)) {
        samples.push({ t: time, y: deltaY });
        offset.set(dragOffset(dragStart + deltaY, height));
      }
      dragging = false;
      const velocity = releaseVelocity(samples, time);
      samples = [];
      options.onRelease?.();
      api.settleTo(releaseTarget(offset.get(), velocity, height, options.detents()), velocity);
    },
    settleTo(target, velocity = 0) {
      if (target === "dismiss") {
        dismissing = true;
        // Con reduced motion el sheet se queda donde se soltó y se funde.
        if (!options.reducedMotion()) run(height, velocity);
        options.requestDismiss();
        return;
      }
      setDetent(target);
      const to = detentOffset(target, height);
      if (options.reducedMotion()) {
        stop();
        offset.jump(to);
        return;
      }
      run(to, velocity);
    },
    cycle() {
      const detents = options.detents();
      if (detents.length < 2 || dismissing) return;
      const next = detents[(detents.indexOf(detent) + 1) % detents.length];
      api.settleTo(next, 0);
    },
  };
  return api;
}
