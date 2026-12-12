import { FOODS } from "./meal-catalog";
import type { FoodId } from "./meal-catalog";

/** Alimentos que se cuentan por unidad (singular, plural); el resto va en gramos. */
const UNIT_NOUNS: Partial<Record<FoodId, readonly [string, string]>> = {
  egg: ["huevo", "huevos"],
  arepa: ["arepa", "arepas"],
  bread: ["tajada", "tajadas"],
  orange: ["naranja", "naranjas"],
  ban: ["banano", "bananos"],
  apple: ["manzana", "manzanas"],
};

export type FoodPortion =
  | { kind: "units"; count: number; noun: string }
  | { kind: "grams"; grams: number };

const isFood = (id: string): id is FoodId => id in FOODS;

/**
 * Porción humana (N11): «2 huevos», «1 arepa», «1,5 tajadas» si el alimento
 * tiene peso por unidad; si no, gramos redondeados («150 g»).
 */
export function foodPortion(id: string, grams: number): FoodPortion {
  const nouns = isFood(id) ? UNIT_NOUNS[id] : undefined;
  const unitG = isFood(id) ? FOODS[id][7] : 0;
  if (nouns && unitG > 0) {
    const count = Math.round((grams / unitG) * 2) / 2;
    if (count >= 0.5) {
      return { kind: "units", count, noun: count === 1 ? nouns[0] : nouns[1] };
    }
  }
  return { kind: "grams", grams: Math.max(1, Math.round(grams / 5) * 5) };
}

/** kcal de una porción si el alimento está en el catálogo local (por 100 g). */
export function foodKcal(id: string, grams: number): number | undefined {
  return isFood(id) ? Math.round((FOODS[id][2] * grams) / 100) : undefined;
}
