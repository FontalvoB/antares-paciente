import type { CSSProperties, ReactNode } from "react";
import { RingProgress } from "../RingProgress";
import { strokeTransition } from "../../design/motion";
import "./ia-native.css";

/**
 * Anillo de progreso IA-native (AWA-204). Reutiliza el primitivo SVG
 * `RingProgress` con los tokens del spec: trazo de 600 ms con el easing de
 * entrada; con reduced motion muestra el valor directo.
 *
 * El trazo se anima desde el valor en pantalla, así que un cambio a mitad de
 * animación continúa sin saltos.
 */
export interface ProgressRingProps {
  /** Progreso entre 0 y 1. */
  value: number;
  /** Nombre accesible (p. ej. "Pasos del protocolo"). */
  label: string;
  /** Texto accesible del valor (p. ej. "3 de 5"). Por defecto, el porcentaje. */
  valueText?: string;
  /** Diámetro en px. Inicio v2: 64; Protocolo: 92. */
  size?: number;
  /** Grosor del trazo en px. Inicio v2: 7; Protocolo: 10. */
  stroke?: number;
  children?: ReactNode;
  className?: string;
}

export function ProgressRing({ value, label, valueText, size = 64, stroke = 7, children, className }: ProgressRingProps) {
  const pct = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(pct * 100);
  return (
    <div
      className={["ia-ring", className].filter(Boolean).join(" ")}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={valueText ?? `${percent}%`}
      style={{ "--ia-ring-size": `${size}px` } as CSSProperties}
    >
      <RingProgress
        value={pct}
        size={size}
        stroke={stroke}
        trackColor="var(--aw-line)"
        color="var(--aw-iris)"
        transition={strokeTransition}
      >
        <span aria-hidden="true" className="ia-ring-center">{children}</span>
      </RingProgress>
    </div>
  );
}
