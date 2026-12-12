import type { ProtocolStepId } from "../state/wellness-home-store";

/**
 * Contenido estático de cada paso del protocolo: por qué importa y un consejo
 * práctico. Claves i18n en español (se traducen con `t()` en la vista).
 *
 * Tono (DESIGN.md): cercano, sin culpa, sin promesas de resultados ni lenguaje
 * clínico. Una o dos líneas por texto.
 */
export interface ProtocolStepContent {
  /** Por qué importa el paso, en una o dos líneas. */
  why: string;
  /** Consejo práctico para hoy. */
  tip: string;
}

export const PROTOCOL_STEP_CONTENT: Record<
  ProtocolStepId,
  ProtocolStepContent
> = {
  exercise: {
    why: "Moverte un poco cada día crea hábito.",
    tip: "Si tienes poco tiempo, elige la sesión corta.",
  },
  diet: {
    why: "Planear tus comidas te ahorra decisiones.",
    tip: "Deja agua a la vista para recordar beber.",
  },
  vitals: {
    why: "Tus registros muestran cambios con el tiempo.",
    tip: "Compara medidas tomadas a la misma hora.",
  },
  emotional: {
    why: "Nombrar tu ánimo te ayuda a notar patrones.",
    tip: "Elige cómo te sientes en este momento.",
  },
  chest: {
    why: "El cofre reconoce tu constancia de hoy.",
    tip: "Mañana tendrás otra oportunidad.",
  },
};
