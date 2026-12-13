import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useReducedMotion, type Transition, type Variant, type Variants } from "framer-motion";
import { reducedFadeTransition, springs, type SpringToken } from "../design/motion";
import { getNativeMotionPreferences, subscribeNativeMotion } from "../services/native-motion-preference";

function useMediaPreference(query: string, fallback: boolean) {
  const media = useMemo(() => globalThis.window?.matchMedia?.(query), [query]);
  const subscribe = useCallback((onChange: () => void) => {
    media?.addEventListener("change", onChange);
    return () => media?.removeEventListener("change", onChange);
  }, [media]);
  return useSyncExternalStore(subscribe, () => media?.matches ?? fallback, () => fallback);
}

/** `prefers-reduced-transparency: reduce` → el vidrio debe pintarse opaco. */
export function useReducedTransparency(): boolean {
  const native = useSyncExternalStore(subscribeNativeMotion, getNativeMotionPreferences, () => undefined);
  const media = useMediaPreference("(prefers-reduced-transparency: reduce)", false);
  return native?.reducedTransparency ?? media;
}

/** Deja solo la opacidad de cada estado y la anima con el fundido de 150 ms. */
function toFade(variant: Variant): Variant;
function toFade(variant: Variant | string): Variant | string;
function toFade(variant: Variant | string): Variant | string {
  // Una variante dinámica puede devolver el nombre de otra: ya está reducida.
  if (typeof variant === "string") return variant;
  if (typeof variant === "function") {
    return ((...args: Parameters<typeof variant>) => toFade(variant(...args))) as Variant;
  }
  const opacity = variant.opacity;
  const target = Array.isArray(opacity) ? opacity.filter(value => value != null).pop() : opacity;
  return { opacity: target ?? 1, transition: reducedFadeTransition };
}

export function toReducedVariants(variants: Variants): Variants {
  return Object.fromEntries(
    Object.entries(variants).map(([name, variant]) => [name, toFade(variant)]),
  );
}

export interface MotionPrefs {
  reducedMotion: boolean;
  reducedTransparency: boolean;
  /** Spring del token, o el fundido de 150 ms con reduced motion. */
  transition: (token?: SpringToken) => Transition;
  /** Las variantes dadas, o su versión de solo opacidad con reduced motion. */
  variants: (full: Variants) => Variants;
}

/**
 * Preferencias de motion del sistema sobre `useReducedMotion` de framer-motion.
 * Con reduced motion no hay desplazamientos ni bucles: solo fundidos de 150 ms.
 */
export function useMotionPrefs(): MotionPrefs {
  const initialReducedMotion = useReducedMotion() ?? false;
  const mediaReducedMotion = useMediaPreference("(prefers-reduced-motion: reduce)", initialReducedMotion);
  const mediaReducedTransparency = useMediaPreference("(prefers-reduced-transparency: reduce)", false);
  const native = useSyncExternalStore(subscribeNativeMotion, getNativeMotionPreferences, () => undefined);
  const reducedMotion = native?.reducedMotion ?? mediaReducedMotion;
  const reducedTransparency = native?.reducedTransparency ?? mediaReducedTransparency;

  return useMemo(
    () => ({
      reducedMotion,
      reducedTransparency,
      // Mounted Framer elements otherwise keep the OS preference from startup.
      transition: (token: SpringToken = "default") => reducedMotion
        ? reducedFadeTransition
        : { ...springs[token], reduceMotion: false },
      variants: (full: Variants) => (reducedMotion ? toReducedVariants(full) : full),
    }),
    [reducedMotion, reducedTransparency],
  );
}
