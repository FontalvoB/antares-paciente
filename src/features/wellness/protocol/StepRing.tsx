import type { CSSProperties, ReactNode } from "react";
import type { ProtocolStepId } from "../state/wellness-home-store";
import { stepColor } from "./step-visuals";

/**
 * Anillo del día: un segmento por paso, en el orden del plan, pintado con el
 * color del paso cuando está hecho (Apple Fitness: progreso de un vistazo).
 * El centro lleva la cifra; el nombre accesible lo da `label`/`valueText`.
 */
export function StepRing({
  steps,
  size = 132,
  stroke = 12,
  label,
  valueText,
  children,
}: {
  steps: readonly { id: ProtocolStepId; done: boolean }[];
  size?: number;
  stroke?: number;
  label: string;
  valueText: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const gap = 10; // px de separación entre segmentos (más el remate redondo)
  const segment = circumference / steps.length;
  const done = steps.filter((step) => step.done).length;
  return (
    <div
      className="pr-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={steps.length}
      aria-valuenow={done}
      aria-valuetext={valueText}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <g transform={`rotate(-90 ${c} ${c})`}>
          {steps.map((step, index) => (
            <circle
              key={step.id}
              className={`pr-ring-seg${step.done ? " is-done" : ""}`}
              style={{ "--seg-c": stepColor(step.id) } as CSSProperties}
              cx={c}
              cy={c}
              r={r}
              fill="none"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${segment - gap - stroke} ${circumference}`}
              strokeDashoffset={-(index * segment + (gap + stroke) / 2)}
            />
          ))}
        </g>
      </svg>
      <div className="pr-ring-center">{children}</div>
    </div>
  );
}
