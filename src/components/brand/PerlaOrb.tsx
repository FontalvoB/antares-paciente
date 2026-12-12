import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import "./perla-orb.css";

/**
 * Orbe perla-iris: la presencia de Vita y la marca Agentic Wellness AI.
 *
 * Misma composición que la orbe del ERP (`coppaddresd-front/.../brand-orb.tsx`):
 * un cuerpo claro y difuminado con nubes de color y, encima, capas de ojos
 * apiladas en el mismo encuadre que permiten parpadear y cambiar la mirada sin
 * vídeo ni WebGL. Sin anillo.
 *
 * Excepción Ionic-first justificada: es una ilustración de marca animada; Ionic
 * no ofrece equivalente (skill `ionic-components` §Excepciones).
 */

export type PerlaState =
  "idle" | "connecting" | "listening" | "thinking" | "speaking" | "muted";
export type PerlaSize = "xs" | "sm" | "md" | "lg" | "xl";

interface PerlaOrbProps {
  /** Estado del agente: cambia mirada, ondas y ritmo. */
  state?: PerlaState;
  size?: PerlaSize;
  /**
   * Carga las capas de expresión (parpadeo y mirada). Por defecto solo en
   * tamaños donde el gesto se aprecia; en avatares diminutos basta la base.
   */
  expressive?: boolean;
  /** Nivel de audio 0..1 leído en cada frame (voz). No pasa por React. */
  level?: () => number;
  /**
   * Presencia serena: sin saltos ni guiños en reposo (p. ej. pantalla SOS).
   * Por defecto la orbe tiene personalidad: salta, se inclina y guiña.
   */
  calm?: boolean;
  paused?: boolean;
  /** Texto accesible. Sin él, la orbe es decorativa (`aria-hidden`). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

import { PERLA_BASE as BASE } from "./assets";
const LAYERS = [
  "body",
  "eyes-open",
  "eyes-half",
  "eyes-closed",
  "eyes-gaze",
] as const;
const REDUCED = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.(REDUCED).matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.(REDUCED);
    if (!media) return;
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function PerlaOrb({
  state = "idle",
  size = "md",
  expressive,
  level,
  label,
  calm = false,
  paused = false,
  className,
  style,
}: PerlaOrbProps) {
  const root = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const [layersReady, setLayersReady] = useState(false);
  const [layersFailed, setLayersFailed] = useState(false);
  const loaded = useRef(new Set<string>());
  const lively = !calm && state === "idle";
  const wantsLayers =
    (expressive ?? (size !== "xs" && size !== "sm")) &&
    !reduced &&
    !layersFailed;
  const showLayers = wantsLayers && layersReady;

  // Parpadeo con cadencia constante; los gestos (salto, mirada, guiño) van
  // aparte para que los ojos nunca pasen demasiado tiempo abiertos.
  useEffect(() => {
    const orb = root.current;
    if (!orb || paused || !showLayers) return;
    const timers = new Set<number>();
    let stopped = false;
    let blinking = false;
    const at = (ms: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!stopped) fn();
      }, ms);
      timers.add(id);
    };
    const eyes = (phase?: string) =>
      phase
        ? orb.setAttribute("data-eyes", phase)
        : orb.removeAttribute("data-eyes");
    const blink = (done: () => void) => {
      blinking = true;
      eyes("half");
      at(50, () => eyes("closed"));
      at(110, () => eyes("half"));
      at(160, () => {
        blinking = false;
        eyes();
        done();
      });
    };
    const wink = (done: () => void) => {
      orb.setAttribute("data-wink", "");
      at(70, () => eyes("wink-half"));
      at(140, () => eyes("wink"));
      at(660, () => eyes("wink-half"));
      at(730, () => eyes());
      at(860, () => {
        orb.removeAttribute("data-wink");
        done();
      });
    };

    const scheduleBlink = () => {
      at(2400 + Math.random() * 1600, () => {
        if (orb.hasAttribute("data-wink")) {
          at(350, scheduleBlink);
          return;
        }
        blink(scheduleBlink);
      });
    };

    const scheduleGesture = () => {
      if (!lively) {
        at(9000 + Math.random() * 5000, scheduleGesture);
        return;
      }
      at(4200 + Math.random() * 4500, () => {
        if (blinking) {
          at(280, scheduleGesture);
          return;
        }
        const roll = Math.random();
        const gesture = roll < 0.35 ? "wink" : roll < 0.68 ? "hop" : "glance";
        if (gesture === "wink") {
          wink(scheduleGesture);
          return;
        }
        const duration = 800 + Math.round(Math.random() * 650);
        orb.style.setProperty("--perla-duration", `${duration}ms`);
        orb.style.setProperty(
          "--perla-direction",
          Math.random() < 0.5 ? "-1" : "1",
        );
        orb.dataset.gesture = gesture;
        at(duration, () => {
          delete orb.dataset.gesture;
          scheduleGesture();
        });
      });
    };

    scheduleBlink();
    scheduleGesture();
    return () => {
      stopped = true;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      delete orb.dataset.gesture;
      orb.style.removeProperty("--perla-duration");
      orb.style.removeProperty("--perla-direction");
      orb.removeAttribute("data-eyes");
      orb.removeAttribute("data-wink");
    };
  }, [showLayers, lively, paused]);

  // Nivel de audio → variable CSS por frame, suavizado (ataque rápido, caída
  // lenta) para que la orbe respire con la voz sin temblar ni re-renderizar.
  useEffect(() => {
    const orb = root.current;
    if (!orb || !level || reduced || paused) return;
    let frame = 0;
    let smooth = 0;
    const tick = () => {
      let raw = 0;
      try {
        raw = level();
      } catch {
        raw = 0;
      }
      const value = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
      smooth += (value - smooth) * (value > smooth ? 0.45 : 0.12);
      orb.style.setProperty("--perla-level", smooth.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      orb.style.removeProperty("--perla-level");
    };
  }, [level, reduced, paused]);

  const classes = [
    "perla-orb",
    `perla-${size}`,
    `is-${state}`,
    calm && "is-calm",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      ref={root}
      className={classes}
      style={style}
      data-motion={reduced ? "reduced" : undefined}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <span className="perla-shadow" aria-hidden="true" />
      <span className="perla-frame">
        <img
          className="perla-base"
          src={`${BASE}/hero-800.webp`}
          alt=""
          width={800}
          height={800}
          decoding="async"
          draggable={false}
          data-hidden={showLayers || undefined}
        />
        {wantsLayers && (
          <span className="perla-layers" data-ready={layersReady || undefined}>
            {LAYERS.map((name) => (
              <img
                key={name}
                data-layer={name}
                src={`${BASE}/expressions/${name}.webp`}
                alt=""
                width={512}
                height={512}
                decoding="async"
                draggable={false}
                onLoad={() => {
                  loaded.current.add(name);
                  if (loaded.current.size === LAYERS.length)
                    setLayersReady(true);
                }}
                onError={() => {
                  setLayersReady(false);
                  setLayersFailed(true);
                }}
              />
            ))}
          </span>
        )}
        {/* Volumen (aw-ux-base): terminador, caída de borde, rebote y
            especular sobre la ilustración plana para que se lea como esfera. */}
        <span className="perla-volume" aria-hidden="true" />
      </span>
    </span>
  );
}
