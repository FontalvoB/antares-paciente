/**
 * Reglas del aviso de Vita (AWA-210; las reutilizará el Vita hub de AWA-205).
 *
 * Elige el aviso más útil del momento a partir de datos reales del día. Nunca
 * inventa horarios, dosis ni cifras: si falta un dato, la regla no aplica.
 * Los textos son claves en español; se traducen al pintar.
 */
import type { HomeToday } from "../home/home-today";
import { WATER_SERVING_ML } from "../nutrition/diet-plan";
import type { ProtocolStepId } from "../state/wellness-home-store";

export type VitaSuggestionId = "close-day" | "water" | "next-step" | "day-done" | "paused" | "ask";

export interface VitaSuggestion {
  id: VitaSuggestionId;
  /** Clave i18n (español). */
  text: string;
  params?: Record<string, string>;
}

/** Hora local a partir de la que se sugiere cerrar el día. */
export const CLOSE_DAY_HOUR = 19;

export const NEXT_STEP_TEXT: Record<ProtocolStepId, string> = {
  exercise: "Tu siguiente paso de hoy es tu sesión de ejercicio.",
  diet: "Tu siguiente paso de hoy es registrar tus comidas.",
  vitals: "Tu siguiente paso de hoy es medir tus signos vitales.",
  emotional: "Tu siguiente paso de hoy es tu registro emocional.",
  chest: "Completaste los pasos: abre el cofre del día.",
};

/** Avisos aplicables, del más útil al menos útil. El último siempre aplica. */
export function rankVitaSuggestions(today: HomeToday, now: Date, format: (value: number) => string = String): VitaSuggestion[] {
  const list: VitaSuggestion[] = [];
  if (today.status === "ready") {
    if (today.paused) list.push({ id: "paused", text: "Tu plan está en pausa. Si lo necesitas, pregúntame lo que quieras." });
    if (!today.paused && today.closeDayOpen && now.getHours() >= CLOSE_DAY_HOUR) {
      list.push({ id: "close-day", text: "¿Cerramos el día? Te toma menos de un minuto." });
    }
    if (today.water && today.water.value !== null && today.water.goal > 0) {
      const glasses = Math.ceil((today.water.goal - today.water.value) / WATER_SERVING_ML);
      if (glasses === 1) list.push({ id: "water", text: "Te falta 1 vaso de agua para tu meta de hoy." });
      else if (glasses > 1) list.push({ id: "water", text: "Te faltan {count} vasos de agua para tu meta de hoy.", params: { count: format(glasses) } });
    }
    if (today.steps) {
      if (today.steps.nextStep) list.push({ id: "next-step", text: NEXT_STEP_TEXT[today.steps.nextStep] });
      else list.push({ id: "day-done", text: "¡Completaste tu protocolo de hoy! Buen trabajo." });
    }
  }
  list.push({ id: "ask", text: "¿En qué te ayudo hoy? Toca para hablar conmigo." });
  return list;
}

/** El aviso más útil que el paciente no descartó hoy. */
export function pickVitaSuggestion(
  today: HomeToday,
  now: Date,
  dismissed: ReadonlySet<VitaSuggestionId>,
  format?: (value: number) => string,
): VitaSuggestion {
  const ranked = rankVitaSuggestions(today, now, format);
  return ranked.find((item) => !dismissed.has(item.id)) ?? ranked[ranked.length - 1];
}
