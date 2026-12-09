import type { MotionProps } from "framer-motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";

/** "Tarjetas con stagger 50 ms, tope 300 ms" (spec Home v2). */
export const CARD_STAGGER_S = 0.05;
export const CARD_STAGGER_MAX_S = 0.3;
/** Las capas entran en orden: saludo, nube y tarjetas. */
const LAYER_DELAY_S = { greeting: 0, cloud: 0.08, cards: 0.16 } as const;

/**
 * Entrada de Inicio en 3 capas (AWA-210). Con reduced motion: sin pop ni
 * stagger, solo el fundido de 150 ms (`useMotionPrefs`).
 */
export function useHomeEntrance() {
  const { reducedMotion, transition } = useMotionPrefs();
  const fade: MotionProps = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: transition() };
  return {
    reducedMotion,
    greeting: reducedMotion ? fade : {
      initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 },
      transition: { ...transition("default"), delay: LAYER_DELAY_S.greeting },
    } satisfies MotionProps,
    cloudDelay: reducedMotion ? 0 : LAYER_DELAY_S.cloud,
    card: (order: number): MotionProps => reducedMotion ? fade : {
      initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 },
      transition: {
        ...transition("default"),
        delay: LAYER_DELAY_S.cards + Math.min(order * CARD_STAGGER_S, CARD_STAGGER_MAX_S),
      },
    },
  };
}
