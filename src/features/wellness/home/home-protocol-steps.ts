import type { Screen } from "../../../types";
import { PROTOCOL_STEPS, type ProtocolStepId } from "../state/wellness-home-store";
import type { HomeToday } from "./home-today";

export type ProtocolStepState = "done" | "next" | "todo";

export interface ProtocolStepView {
  id: ProtocolStepId;
  /** Clave i18n (español). */
  label: string;
  state: ProtocolStepState;
  /** Pantalla existente donde se completa el paso. */
  screen: Screen;
}

/** Destinos ya publicados; el cofre y el paso emocional viven en el protocolo. */
const STEP_SCREEN: Record<ProtocolStepId, Screen> = {
  exercise: "wellness-exercise",
  diet: "wellness-diet",
  vitals: "wellness-vitals",
  emotional: "protocol",
  chest: "protocol",
};

/**
 * Los cinco pasos del protocolo de hoy para Inicio (AWA-214).
 *
 * Devuelve `null` si el estado de los pasos no está confirmado, el plan no
 * está listo o está en pausa: Inicio no muestra un 0/5 inventado.
 */
export function protocolStepsView(today: HomeToday): ProtocolStepView[] | null {
  const completed = today.completedStepIds;
  if (today.status !== "ready" || today.paused || !completed) return null;
  const next = PROTOCOL_STEPS.find((step) => !completed.includes(step.id))?.id ?? null;
  return PROTOCOL_STEPS.map((step) => ({
    id: step.id,
    label: step.id === "emotional" ? "Ánimo" : step.label,
    state: completed.includes(step.id) ? "done" : step.id === next ? "next" : "todo",
    screen: STEP_SCREEN[step.id],
  }));
}
