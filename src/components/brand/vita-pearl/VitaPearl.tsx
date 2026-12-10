import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { createPearlEngine, type PearlEngine, type PearlReaders } from "./pearl-engine";
import type { VitaPearlExpression } from "./pearl-model";
import type { PearlLayout, PearlTone } from "./pearl-render";
import "./vita-pearl.css";

export type { VitaPearlExpression } from "./pearl-model";

export interface VitaPearlHandle {
  /** Saludo breve (asoma el rostro y vuelve al estado real). */
  greet(): void;
  /** Aplastamiento al presionar. */
  press(): void;
  /** Suelta; `bounce` = rebote del soltar (no en una cancelación por scroll). */
  release(bounce: boolean): void;
}

type Variant = "home" | "voice";

const LAYOUTS: Record<Variant, PearlLayout> = {
  home: { radius: 0.3, centerY: 0.48, faceScale: 1.18 },
  voice: { radius: 0.3, centerY: 0.5 },
};
const FPS: Record<Variant, number> = { home: 30, voice: 60 };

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
  reducedMotion,
  fallback,
  tone = "light",
  paused = false,
  readInputLevel,
  readOutputLevel,
  claimGreeting,
  ambient = false,
  ref,
}: {
  expression: VitaPearlExpression;
  variant: Variant;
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
  /** Asoma el rostro de vez en cuando mientras reposa (Inicio). Nunca con reduced motion. */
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
  const readers = useRef<PearlReaders>({});
  readers.current = { input: readInputLevel, output: readOutputLevel };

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
        layout: LAYOUTS[variant],
        fps: FPS[variant],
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
  }, [showCanvas, variant]);

  useEffect(() => {
    engine.current?.update({ expression, reduced: reducedMotion, tone, paused });
  }, [expression, reducedMotion, tone, paused, mode]);

  useImperativeHandle(ref, () => ({
    greet: () => engine.current?.greet(),
    press: () => engine.current?.press(),
    release: (bounce: boolean) => engine.current?.release(bounce),
  }), []);

  return (
    <span className={`vita-pearl vita-pearl-${variant}`} data-pearl={mode} data-expression={expression} aria-hidden="true">
      {mode !== "live" && fallback}
      {showCanvas && <canvas ref={canvasRef} className="vita-pearl-canvas" />}
    </span>
  );
}
