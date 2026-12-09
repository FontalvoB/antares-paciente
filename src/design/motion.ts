import type { Transition } from "framer-motion";

/**
 * Tokens de motion IA-native (AWA-204, Figma "P2 · 09 · Spec de animaciones").
 *
 * Única fuente de duraciones, easings y springs para los componentes nuevos:
 * no escribir números de animación fuera de este archivo.
 *
 * Los springs del spec vienen en notación Apple (damping / response) y se
 * convierten a framer-motion con `bounce = 1 - damping` y `duration = response`.
 *
 * Regla: animar solo `transform` y `opacity`; todo gesto debe ser interrumpible.
 */

/** Duraciones en milisegundos (para CSS y temporizadores). */
export const durations = {
  fast: 150,
  base: 240,
  slow: 400,
} as const;

export type DurationToken = keyof typeof durations;

/** Duración en segundos, que es la unidad de framer-motion. */
export function seconds(token: DurationToken): number {
  return durations[token] / 1000;
}

/** Easing de entrada: `cubic-bezier(.16,1,.3,1)`. */
export const easeEnter = [0.16, 1, 0.3, 1] as const;
export const easeEnterCss = "cubic-bezier(.16,1,.3,1)";

/** Parámetros de spring tal como los escribe el spec (notación Apple). */
export interface AppleSpring {
  damping: number;
  /** Segundos. */
  response: number;
}

export const appleSprings = {
  default: { damping: 1.0, response: 0.35 },
  momentum: { damping: 0.8, response: 0.35 },
  sheet: { damping: 0.9, response: 0.35 },
  playful: { damping: 0.7, response: 0.3 },
} as const satisfies Record<string, AppleSpring>;

export type SpringToken = keyof typeof appleSprings;

/** Convierte damping/response de Apple a un spring de framer-motion. */
export function toFramerSpring({ damping, response }: AppleSpring): Transition {
  // Redondeo a centésimas para evitar 0.09999… en `1 - 0.9`.
  const bounce = Math.round((1 - damping) * 100) / 100;
  return { type: "spring", bounce, duration: response };
}

export const springs: Record<SpringToken, Transition> = {
  default: toFramerSpring(appleSprings.default),
  momentum: toFramerSpring(appleSprings.momentum),
  sheet: toFramerSpring(appleSprings.sheet),
  playful: toFramerSpring(appleSprings.playful),
};

/** Alternativa con reduced motion: fundido de 150 ms, sin desplazamientos ni bucles. */
export const reducedFadeTransition: Transition = { duration: seconds("fast") };

/**
 * Duraciones propias de una fila concreta del spec (no son escalones de la
 * escala `durations`): trazo de anillos/barras y fundido de sheets con
 * reduced motion.
 */
export const specDurations = {
  /** "Anillo kcal y barras de macros": trazo 600 ms con `easeEnter`. */
  stroke: 600,
  /** "Sheets (resultado, detalle, cambio)": alternativa reduced motion. */
  sheetReducedFade: 200,
  /** "Orbe Perla en reposo": ciclo completo de respiración (sube y vuelve). */
  pearlBreath: 6400,
} as const;

/** Escalas del spec. */
export const scales = {
  /** "Cara de ánimo": escala 1.08 con spring `playful`. */
  moodFace: 1.08,
  /** "Orbe Perla en reposo": escala máxima de la respiración (1 → 1.02 → 1). */
  pearlBreath: 1.02,
} as const;

/** Transición del trazo de anillos y barras (600 ms, easing de entrada). */
export const strokeTransition: Transition = {
  duration: specDurations.stroke / 1000,
  ease: easeEnter,
};

/** Fundido de 200 ms de los sheets con reduced motion. */
export const sheetReducedFadeTransition: Transition = {
  duration: specDurations.sheetReducedFade / 1000,
};

/**
 * "Orbe Perla en reposo": respiración 1 → 1.02 → 1 en 6,4 s por ciclo, en
 * bucle, sin haptic. Con reduced motion la orbe queda estática (escala 1).
 */
export const pearlBreathKeyframes = [1, scales.pearlBreath, 1] as const;

export const pearlBreathTransition: Transition & { reduceMotion: false } = {
  // El componente comprueba la preferencia en vivo antes de aplicar este ciclo.
  reduceMotion: false,
  duration: specDurations.pearlBreath / 1000,
  ease: "easeInOut",
  times: [0, 0.5, 1],
  repeat: Infinity,
};
