import { spring } from "framer-motion";
import { easeEnterCss, appleSprings, type SpringToken } from "./motion";

/**
 * Curva CSS `linear(...)` muestreada del mismo spring de framer-motion que usa
 * `springs[token]`, para animaciones que no pasan por framer-motion (Web
 * Animations de Ionic). Si el motor no soporta `linear()`, cae al easing de
 * entrada del spec.
 */
export interface CssSpring {
  easing: string;
  /** Milisegundos hasta el reposo. */
  duration: number;
}

const cache = new Map<SpringToken, CssSpring>();

function supportsLinearEasing(): boolean {
  try {
    return globalThis.CSS?.supports?.("animation-timing-function", "linear(0, 1)") ?? false;
  } catch {
    return false;
  }
}

export function cssSpring(token: SpringToken): CssSpring {
  const cached = cache.get(token);
  if (cached) return cached;
  const { damping, response } = appleSprings[token];
  const bounce = Math.round((1 - damping) * 100) / 100;
  // `spring()` trabaja en ms; su `toString()` da "<duración>ms linear(...)".
  const generator = spring({ keyframes: [0, 1], bounce, duration: response * 1000 });
  const match = /^(\d+(?:\.\d+)?)ms (linear\(.+\))$/.exec(String(generator));
  const result: CssSpring = match && supportsLinearEasing()
    ? { duration: Number(match[1]), easing: match[2] }
    : { duration: response * 1000, easing: easeEnterCss };
  cache.set(token, result);
  return result;
}
