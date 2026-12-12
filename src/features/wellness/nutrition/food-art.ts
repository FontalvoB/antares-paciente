/**
 * Íconos 3D de alimentos (src/assets/foods/<código>.webp, 256 px, transparentes).
 * El código es la clave de `foods` del motor (egg, rice, avo…). Si falta un
 * código, quien llama usa la ilustración de la comida (MEAL_ART) como respaldo.
 */
const FOOD_ART = import.meta.glob<string>("../../../assets/foods/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

export function foodArt(code: string): string | undefined {
  return FOOD_ART[`../../../assets/foods/${code}.webp`];
}

/** Ícono que representa cada macro en el héroe del día (N10). */
export const MACRO_FOOD = {
  proteinG: "chicken",
  carbsG: "rice",
  fatG: "avo",
  fiberG: "veg",
} as const;
