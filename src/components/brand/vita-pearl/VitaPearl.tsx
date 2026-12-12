import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { createPearlEngine, type PearlEngine, type PearlReaders } from "./pearl-engine";
import type { VitaPearlExpression } from "./pearl-model";
import type { PearlLayout, PearlTone } from "./pearl-render";
import "./vita-pearl.css";

export type { VitaPearlExpression } from "./pearl-model";

export interface VitaPearlHandle {
  /** Saludo breve (asoma el rostro y vuelve al estado real). */
  greet(): void;
  /** Momento de logro breve; solo para un logro real recién confirmado. */
  celebrate(): void;
  /** Aplastamiento al presionar. */
  press(): void;
  /** Suelta; `bounce` = rebote del soltar (no en una cancelación por scroll). */
  release(bounce: boolean): void;
}

type Variant = "home" | "voice";

const LAYOUTS: Record<Variant, PearlLayout> = {
  home: { radius: 0.3, centerY: 0.48, faceScale: 1.18, contourPoints: 36 },
  voice: { radius: 0.3, centerY: 0.5 },
};

/** Sondeo por montaje: un entorno sin Canvas 2D se queda con el respaldo estático. */
function canvas2dAvailable(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("2d"));
  } catch {
    return false;
  }
}

/**
 * Perla Viva de Vita (AWA-216): masa nacarada iridiscente en Canvas 2D que se
 * aplasta desde su base, respira y asoma un rostro según el estado real.
 * Decorativa (`aria-hidden`): los estados accesibles los dan sus contenedores.
 * Pinta `fallback` mientras sondea o si el lienzo no está disponible o falla.
 */
export function VitaPearl({
  expression,
  variant,
  size,
  gaze,
  reducedMotion,
  fallback,
  tone = "light",
  paused = false,
  readInputLevel,
  readOutputLevel,
  claimGreeting,
  claimCelebration,
  ambient = false,
  ref,
}: {
  expression: VitaPearlExpression;
  variant: Variant;
  size?: "hero" | "dock" | "profile" | "inline";
  gaze?: PearlReaders["gaze"];
  reducedMotion: boolean;
  fallback: ReactNode;
  tone?: PearlTone;
  paused?: boolean;
  /** Voz del paciente, solo se lee escuchando. Omitir con el micrófono silenciado. */
  readInputLevel?: () => number;
  /** Voz de Vita, solo se lee hablando (aunque el micrófono del paciente esté silenciado). */
  readOutputLevel?: () => number;
  /**
   * Se consulta una vez, al quedar vivo el lienzo: `true` = saludar. Quien la
   * pasa decide cuántas veces (p. ej. una por llamada) y la marca como usada.
   */
  claimGreeting?: () => boolean;
  /**
   * Se consulta una vez, al quedar vivo el lienzo: `true` = momento de logro.
   * Quien la pasa garantiza que el logro es real y lo marca como usado.
   */
  claimCelebration?: () => boolean;
  /** Conserva la sonrisa en reposo. Las miradas se detienen con Reducir movimiento. */
  ambient?: boolean;
  ref?: Ref<VitaPearlHandle>;
}) {
  const [mode, setMode] = useState<"probe" | "canvas" | "live" | "fallback">("probe");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<PearlEngine | null>(null);
  const latest = useRef({ expression, reducedMotion, tone, paused, ambient });
  latest.current = { expression, reducedMotion, tone, paused, ambient };
  const claim = useRef(claimGreeting);
  claim.current = claimGreeting;
  const celebration = useRef(claimCelebration);
  celebration.current = claimCelebration;
  const readers = useRef<PearlReaders>({});
  readers.current = { input: readInputLevel, output: readOutputLevel, gaze };

  useEffect(() => {
    setMode(canvas2dAvailable() ? "canvas" : "fallback");
  }, []);

  const showCanvas = mode === "canvas" || mode === "live";
  // El bucle vive con el lienzo; las props cambian por `update`, sin reiniciarlo.
  useEffect(() => {
    if (!showCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const initial = latest.current;
    let instance: PearlEngine;
    try {
      instance = createPearlEngine({
        canvas,
        layout: size === "dock" ? { ...LAYOUTS[variant], floating: true } : LAYOUTS[variant],
        fps: 60,
        expression: initial.expression,
        reduced: initial.reducedMotion,
        tone: initial.tone,
        paused: initial.paused,
        ambient: initial.ambient,
        readers: () => readers.current,
        onFailure: () => {
          engine.current = null;
          setMode("fallback");
        },
      });
    } catch {
      setMode("fallback");
      return;
    }
    engine.current = instance;
    if (claim.current?.()) instance.greet();
    setMode((current) => (current === "canvas" ? "live" : current));
    return () => {
      instance.destroy();
      if (engine.current === instance) engine.current = null;
    };
  }, [showCanvas, variant, size]);

  useEffect(() => {
    engine.current?.update({ expression, reduced: reducedMotion, tone, paused });
  }, [expression, reducedMotion, tone, paused, mode]);

  // Al quedar vivo (una actualización, no un montaje: StrictMode no la repite).
  // Con el respaldo estático no hay logro animado que mostrar.
  useEffect(() => {
    if (mode === "live" && celebration.current?.()) engine.current?.celebrate();
  }, [mode]);

  useImperativeHandle(ref, () => ({
    greet: () => engine.current?.greet(),
    celebrate: () => engine.current?.celebrate(),
    press: () => engine.current?.press(),
    release: (bounce: boolean) => engine.current?.release(bounce),
  }), []);

  return (
    <span className={`vita-pearl vita-pearl-${variant}`} data-orb-size={size} data-pearl={mode} data-expression={expression} aria-hidden="true">
      {mode !== "live" && fallback}
      {showCanvas && <canvas ref={canvasRef} className="vita-pearl-canvas" />}
    </span>
  );
}
