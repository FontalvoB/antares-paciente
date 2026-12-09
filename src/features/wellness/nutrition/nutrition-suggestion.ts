/**
 * Sugerencia única de Vita en la pestaña Hoy (AWA-194, spec nutrition-experience).
 * Se deriva solo de los datos del día y ofrece acciones nutricionales soportadas
 * (ver la comida pendiente o sumar agua). Nunca suplementos, dosis ni diagnósticos.
 */
import type { DietMacros } from "./diet-plan";
import type { MealId } from "./meal-catalog";
import { dietStorageKey, LEGACY_DIET_KEY } from "./diet-store";

const DISMISS_PREFIX = "wellness.diet.suggestion.dismissed";
/** Descarte por propietario (misma identidad que el diario). */
const dismissKey = () => dietStorageKey().replace(LEGACY_DIET_KEY, DISMISS_PREFIX);
const PROTEIN_GAP_G = 15;
const WATER_GAP_RATIO = 0.5;
const WATER_AFTER_HOUR = 14;

export type DietSuggestion =
  | {
      kind: "protein";
      gapG: number;
      meal: MealId;
      mealLabel: string;
      mealProteinG: number;
    }
  | { kind: "water"; remainingMl: number };

interface SuggestionInput {
  now: Date;
  consumed: DietMacros;
  goal?: DietMacros;
  /** Siguiente comida del plan sin registrar, con su aporte. */
  nextMeal?: { id: MealId; label: string; proteinG: number };
  waterMl: number;
  waterGoalMl: number | null;
}

export function pickSuggestion(input: SuggestionInput): DietSuggestion | null {
  const { goal, nextMeal, consumed } = input;
  if (goal && nextMeal) {
    const gap = Math.round(goal.proteinG - consumed.proteinG);
    if (gap >= PROTEIN_GAP_G && nextMeal.proteinG > 0) {
      return {
        kind: "protein",
        gapG: gap,
        meal: nextMeal.id,
        mealLabel: nextMeal.label,
        mealProteinG: Math.round(nextMeal.proteinG),
      };
    }
  }
  const { waterGoalMl, waterMl, now } = input;
  if (
    waterGoalMl &&
    now.getHours() >= WATER_AFTER_HOUR &&
    waterMl < waterGoalMl * WATER_GAP_RATIO
  ) {
    return { kind: "water", remainingMl: waterGoalMl - waterMl };
  }
  return null;
}

/** La sugerencia descartada no vuelve el mismo día. */
export function isSuggestionDismissed(date: string) {
  try {
    return localStorage.getItem(dismissKey()) === date;
  } catch {
    return false;
  }
}

export function dismissSuggestion(date: string) {
  try {
    localStorage.setItem(dismissKey(), date);
  } catch {
    // Sin almacenamiento: el descarte dura lo que dure la pantalla.
  }
}
