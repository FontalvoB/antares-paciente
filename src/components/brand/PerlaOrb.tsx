import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import "./perla-orb.css";

/**
 * Orbe perla-iris: la presencia de Vita y la marca Agentic Wellness IA.
 *
 * Misma composición que el ERP (`coppaddresd-front/.../brand-orb.tsx`): una
 * imagen base prioritaria y, encima, capas de expresión apiladas en el mismo
 * encuadre (anillo trasero, cuerpo, ojos, anillo delantero) que permiten
 * parpadear y cambiar la mirada sin vídeo ni WebGL.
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
  /** Texto accesible. Sin él, la orbe es decorativa (`aria-hidden`). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

const BASE = `${import.meta.env.BASE_URL}brand/perla-iris`;
const LAYERS = [
  "ring-back",
  "body",
  "eyes-open",
  "eyes-half",
  "eyes-closed",
  "eyes-gaze",
  "ring-front",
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
  className,
  style,
}: PerlaOrbProps) {
  const root = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const [layersReady, setLayersReady] = useState(false);
  const [layersFailed, setLayersFailed] = useState(false);
  const loaded = useRef(new Set<string>());
  const wantsLayers =
    (expressive ?? (size !== "xs" && size !== "sm")) &&
    !reduced &&
    !layersFailed;

  // Parpadeo aleatorio (4-9 s), como en el ERP. Solo con ojos abiertos.
  useEffect(() => {
    const orb = root.current;
    if (!orb || !layersReady || reduced) return;
    let next = 0;
    let end = 0;
    const blink = () => {
      next = window.setTimeout(
        () => {
          orb.setAttribute("data-blink", "");
          end = window.setTimeout(() => {
            orb.removeAttribute("data-blink");
            blink();
          }, 160);
        },
        4000 + Math.random() * 5000,
      );
    };
    blink();
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(end);
      orb.removeAttribute("data-blink");
    };
  }, [layersReady, reduced]);

  // Nivel de audio → variable CSS por frame, suavizado (ataque rápido, caída
  // lenta) para que la orbe respire con la voz sin temblar ni re-renderizar.
  useEffect(() => {
    const orb = root.current;
    if (!orb || !level || reduced) return;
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
  }, [level, reduced]);

  const classes = ["perla-orb", `perla-${size}`, `is-${state}`, className]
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
      <span className="perla-waves" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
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
          data-hidden={layersReady || undefined}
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
      </span>
    </span>
  );
}
