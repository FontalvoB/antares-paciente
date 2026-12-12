import {
  celebrate as celebrateModel,
  createPearlModel,
  dropOneShot,
  expireOneShot,
  greet as greetModel,
  press as pressModel,
  release as releaseModel,
  setHeld,
  setReduced,
  settle,
  stateDef,
  step,
  type PearlModel,
  type VitaPearlExpression,
} from "./pearl-model";
import { createPearlRenderer, type PearlLayout, type PearlTone } from "./pearl-render";

/** Lectores de nivel ya saneados por la llamada. Solo se leen dentro del cuadro. */
export interface PearlReaders {
  gaze?: () => { x: number; y: number } | undefined;
  input?: () => number;
  output?: () => number;
}

export interface PearlEngineState {
  expression: VitaPearlExpression;
  reduced: boolean;
  tone: PearlTone;
  /** Pausa explícita (p. ej. Inicio tapado por la llamada a pantalla completa). */
  paused: boolean;
}

export interface PearlEngineOptions extends PearlEngineState {
  canvas: HTMLCanvasElement;
  layout: PearlLayout;
  /** Tope de cuadros por segundo. */
  fps: number;
  /** Lectores vigentes; se consultan por referencia para no reiniciar el bucle. */
  readers: () => PearlReaders;
  /** Asomos espontáneos en reposo (Inicio). Viven en el tiempo del modelo: sin bucle no hay asomo. */
  ambient?: boolean;
  onFailure: () => void;
}

export interface PearlEngine {
  update(next: Partial<PearlEngineState>): void;
  greet(): void;
  /** Momento de logro breve. Solo para un logro real recién confirmado. */
  celebrate(): void;
  press(): void;
  release(bounce: boolean): void;
  destroy(): void;
  /** Solo diagnóstico/pruebas. */
  readonly model: PearlModel;
}

const MAX_DPR = 2;

/**
 * Bucle de la Perla: un rAF con tope de fps que duerme fuera de pantalla, en
 * segundo plano, en pausa o con reduced motion (ahí pinta un cuadro quieto por
 * cambio). Cualquier fallo de dibujo apaga el bucle y avisa para el respaldo.
 */
export function createPearlEngine(options: PearlEngineOptions): PearlEngine {
  const { canvas, layout, fps, readers, onFailure } = options;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const renderer = createPearlRenderer(layout);
  const state: PearlEngineState = {
    expression: options.expression,
    reduced: options.reduced,
    tone: options.tone,
    paused: options.paused,
  };
  const model = createPearlModel(state.expression, state.reduced, options.ambient ?? false);
  if (state.reduced) settle(model);
  const interval = 1000 / Math.max(1, fps);
  let W = 0;
  let H = 0;
  let dpr = 1;
  let raf = 0;
  let lastStep = 0;
  let inView = true;
  let destroyed = false;
  let greetTimer: ReturnType<typeof setTimeout> | undefined;

  const docVisible = () => typeof document === "undefined" || !document.hidden;
  const running = () => !destroyed && !state.reduced && !state.paused && inView && docVisible() && W > 0;

  const fail = () => {
    if (destroyed) return;
    destroy();
    onFailure();
  };

  const paint = () => {
    if (destroyed || !W) return;
    try {
      renderer.draw(ctx, model, W, H, dpr, state.tone);
    } catch {
      fail();
    }
  };

  const paintStill = () => {
    if (state.reduced) settle(model);
    paint();
  };

  const readLevel = (reader?: () => number) => {
    if (!reader) return null;
    try {
      return reader();
    } catch {
      return 0; // SDK desconectado entre cuadros.
    }
  };

  const frame = (ts: number) => {
    raf = 0;
    if (!running()) return;
    if (lastStep && ts - lastStep < interval - 1) {
      schedule();
      return;
    }
    const dt = lastStep ? (ts - lastStep) / 1000 : 1 / 60;
    lastStep = ts;
    try {
      const current = readers();
      step(model, dt, {
        gaze: current.gaze?.(),
        input: model.state === "listening" ? readLevel(current.input) : null,
        output: model.state === "speaking" ? readLevel(current.output) : null,
      });
    } catch {
      fail();
      return;
    }
    paint();
    schedule();
  };

  function schedule() {
    if (raf || !running()) return;
    raf = requestAnimationFrame(frame);
  }

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastStep = 0;
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (!w || !h) return;
    const nextDpr = Math.min(globalThis.devicePixelRatio || 1, MAX_DPR);
    if (w === W && h === H && nextDpr === dpr) return;
    W = w;
    H = h;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    paint();
    schedule();
  };

  const onVisibility = () => {
    lastStep = 0;
    if (docVisible()) schedule();
    else stop();
  };

  const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(canvas);
  const intersection = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      lastStep = 0;
      if (inView) schedule();
      else stop();
    })
    : null;
  intersection?.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  if (!resizeObserver) globalThis.addEventListener?.("resize", resize);

  const clearGreetTimer = () => {
    if (greetTimer !== undefined) clearTimeout(greetTimer);
    greetTimer = undefined;
  };

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stop();
    clearGreetTimer();
    resizeObserver?.disconnect();
    intersection?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    if (!resizeObserver) globalThis.removeEventListener?.("resize", resize);
  }

  /**
   * Momento breve (saludo o logro). Sin movimiento: rostro quieto mientras dura
   * y vuelta al estado real, sin saltos ni aplastamiento.
   */
  function playMoment(enterMoment: (target: PearlModel) => void) {
    if (destroyed) return;
    clearGreetTimer();
    enterMoment(model);
    if (!state.reduced) {
      schedule();
      return;
    }
    paintStill();
    const duration = stateDef(model).oneShot ?? 0;
    greetTimer = setTimeout(() => {
      greetTimer = undefined;
      model.stateT = duration;
      expireOneShot(model);
      paintStill();
    }, duration * 1000);
  }

  resize();

  return {
    model,
    update(next) {
      if (destroyed) return;
      const prev = { ...state };
      Object.assign(state, next);
      if (state.reduced !== prev.reduced) {
        setReduced(model, state.reduced);
        if (state.reduced) {
          stop();
          clearGreetTimer();
          // Sin bucle nada vencería un asomo o saludo en curso: vuelve a la pose real.
          dropOneShot(model);
        }
      }
      if (state.expression !== prev.expression) {
        // Una fase real corta el saludo en curso.
        clearGreetTimer();
        setHeld(model, state.expression);
      }
      if (state.paused && !prev.paused) {
        // Lo que pasó sin verse no se reproduce al volver (sin saludos atrasados).
        stop();
        clearGreetTimer();
        dropOneShot(model);
      }
      if (running()) {
        if (!raf) lastStep = 0;
        schedule();
      } else if (state.reduced || state.tone !== prev.tone) {
        paintStill();
      }
    },
    greet() {
      playMoment(greetModel);
    },
    celebrate() {
      playMoment(celebrateModel);
    },
    press() {
      if (destroyed || state.reduced) return;
      pressModel(model);
      schedule();
    },
    release(bounce) {
      if (destroyed) return;
      releaseModel(model, bounce);
      schedule();
    },
    destroy,
  };
}
