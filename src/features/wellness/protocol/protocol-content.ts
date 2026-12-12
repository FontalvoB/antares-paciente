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

export const PROTOCOL_STEP_CONTENT: Record<ProtocolStepId, ProtocolStepContent> = {
  exercise: {
    why: "Moverte cada día, aunque sea poco, ayuda a sostener tu energía y tu ánimo. La constancia cuenta más que la intensidad.",
    tip: "Si hoy tienes poco tiempo, la versión reducida también suma a tu día.",
  },
  diet: {
    why: "Seguir tu plan de comidas te da estructura y te ahorra decisiones de último momento. El agua acompaña todo el día.",
    tip: "Deja una botella de agua a la vista: así es más fácil recordarla.",
  },
  vitals: {
    why: "Registrar tus signos con regularidad te deja ver cómo cambian con el tiempo y facilita conversar con tu equipo de salud.",
    tip: "Tómalos a la misma hora y en reposo para que puedas compararlos.",
  },
  emotional: {
    why: "Ponerle nombre a cómo te sientes te ayuda a notar patrones y a pedir apoyo cuando lo necesites.",
    tip: "No hay respuestas correctas: responde según cómo estés ahora.",
  },
  chest: {
    why: "El cofre reconoce que completaste tu día. Celebra la constancia, no la perfección.",
    tip: "Si un día no lo abres, mañana es una nueva oportunidad.",
  },
};
