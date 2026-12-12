import type { ProtocolStepId } from "../state/wellness-home-store";

/** Color de cada paso, desde los tokens `--ui-step-*` (sin hex en componentes). */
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

export type Mood = "good" | "ok" | "low";

/** Caras del chequeo emocional (Bien / Normal / Bajo). */
export function MoodFace({ mood }: { mood: Mood }) {
  const mouth =
    mood === "good"
      ? "M9 15c2 2.5 6 2.5 8 0"
      : mood === "ok"
        ? "M9 16h8"
        : "M9 17c2-2.5 6-2.5 8 0";
  return (
    <svg
      className="pi-face"
      width="26"
      height="26"
      viewBox="0 0 26 26"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="pi-face-bg" cx="13" cy="13" r="12" />
      <circle className="pi-face-ink" cx="9.5" cy="10.5" r="1.5" />
      <circle className="pi-face-ink" cx="16.5" cy="10.5" r="1.5" />
      <path className="pi-face-line" d={mouth} />
    </svg>
  );
}
