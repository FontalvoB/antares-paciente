import type { CSSProperties } from "react";
import type { ProtocolStepId } from "../state/wellness-home-store";

/**
 * Ilustraciones propias de los pasos del protocolo (DESIGN.md: personalidad
 * sin tono infantil). Son SVG en línea para que tomen el color del paso desde
 * los tokens `--ui-step-*` (claro/oscuro) y no lleven hex en el componente.
 * Decorativas: siempre `aria-hidden`.
 */
const STEP_COLOR: Record<ProtocolStepId, string> = {
  exercise: "var(--ui-step-exercise)",
  diet: "var(--ui-step-diet)",
  vitals: "var(--ui-step-vitals)",
  emotional: "var(--ui-step-emotional)",
  chest: "var(--ui-step-chest)",
};

export function stepColor(step: ProtocolStepId): string {
  return STEP_COLOR[step];
}

export function ProtocolIllustration({
  step,
  size = 96,
  open = false,
  className,
}: {
  step: ProtocolStepId;
  size?: number;
  /** Cofre abierto (día completo). */
  open?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={["pi", className].filter(Boolean).join(" ")}
      style={{ "--pi-c": STEP_COLOR[step] } as CSSProperties}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="pi-bg" cx="48" cy="48" r="44" />
      <circle className="pi-soft" cx="80" cy="20" r="3" />
      <circle className="pi-soft" cx="14" cy="72" r="2.5" />
      {step === "exercise" && <Exercise />}
      {step === "diet" && <Diet />}
      {step === "vitals" && <Vitals />}
      {step === "emotional" && <Emotional />}
      {step === "chest" && <Chest open={open} />}
    </svg>
  );
}

function Exercise() {
  return (
    <g>
      <path className="pi-line pi-thin" d="M10 50h12M14 58h10M10 66h12" />
      <path
        className="pi-main"
        d="M26 60c0-7 5-11 12-11h7l6-9c2-3 6-3 8 0l7 10c7 2 12 6 12 12v3c0 2-2 4-4 4H30c-2 0-4-2-4-4z"
      />
      <rect className="pi-white pi-outline" x="26" y="66" width="52" height="7" rx="3.5" />
      <path className="pi-white-line" d="M50 50l5 3M54 45l5 3" />
    </g>
  );
}

function Diet() {
  return (
    <g>
      <ellipse className="pi-soft" cx="40" cy="38" rx="8" ry="13" transform="rotate(-30 40 38)" />
      <ellipse className="pi-main" cx="55" cy="35" rx="7" ry="12" transform="rotate(25 55 35)" />
      <circle className="pi-accent" cx="48" cy="44" r="7" />
      <path className="pi-main" d="M20 50h56a28 22 0 0 1-56 0z" />
      <rect className="pi-white pi-outline" x="18" y="47" width="60" height="6" rx="3" />
      <path className="pi-white-line" d="M34 60c4 4 9 5 14 5" />
    </g>
  );
}

function Vitals() {
  return (
    <g>
      <path
        className="pi-main"
        d="M48 76S20 59 20 40c0-9 7-15 15-15 6 0 10 3 13 8 3-5 7-8 13-8 8 0 15 6 15 15 0 19-28 36-28 36z"
      />
      <path className="pi-white-line pi-thick" d="M24 47h12l5-9 7 18 5-9h19" />
    </g>
  );
}

function Emotional() {
  return (
    <g>
      <path className="pi-line pi-thin" d="M48 10v7M48 79v7M10 48h7M79 48h7M21 21l5 5M70 70l5 5M75 21l-5 5M26 70l-5 5" />
      <circle className="pi-main" cx="48" cy="48" r="24" />
      <circle className="pi-white" cx="40" cy="44" r="3" />
      <circle className="pi-white" cx="56" cy="44" r="3" />
      <path className="pi-white-line pi-thick" d="M39 54c5 6 13 6 18 0" />
    </g>
  );
}

function Chest({ open }: { open: boolean }) {
  return (
    <g>
      {open && (
        <path className="pi-line pi-thin" d="M48 12v9M30 18l5 7M66 18l-5 7" />
      )}
      <rect className="pi-main" x="24" y="46" width="48" height="30" rx="5" />
      <rect
        className="pi-soft"
        x="20"
        y={open ? 28 : 36}
        width="56"
        height="12"
        rx="4"
        transform={open ? "rotate(-12 20 40)" : undefined}
      />
      <rect className="pi-white" x="44" y="46" width="8" height="30" />
      {!open && <rect className="pi-white" x="44" y="36" width="8" height="12" />}
      {!open && (
        <path className="pi-line pi-thick" d="M48 36c-6-10-16-8-13-2 2 3 8 3 13 2zm0 0c6-10 16-8 13-2-2 3-8 3-13 2z" />
      )}
    </g>
  );
}

export type Mood = "good" | "ok" | "low";

/** Caras del chequeo emocional (Bien / Normal / Bajo). */
export function MoodFace({ mood }: { mood: Mood }) {
  const mouth =
    mood === "good" ? "M9 15c2 2.5 6 2.5 8 0" : mood === "ok" ? "M9 16h8" : "M9 17c2-2.5 6-2.5 8 0";
  return (
    <svg className="pi-face" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <circle className="pi-face-bg" cx="13" cy="13" r="12" />
      <circle className="pi-face-ink" cx="9.5" cy="10.5" r="1.5" />
      <circle className="pi-face-ink" cx="16.5" cy="10.5" r="1.5" />
      <path className="pi-face-line" d={mouth} />
    </svg>
  );
}
