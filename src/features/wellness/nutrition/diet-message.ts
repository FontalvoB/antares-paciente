/**
 * Sugerencia única de Vita en la pestaña Hoy (AWA-194, spec nutrition-experience).
 * Se deriva solo de los datos del día y ofrece acciones nutricionales soportadas
 * (ver la comida pendiente o sumar agua). Nunca suplementos, dosis ni diagnósticos.
 */
import type { NutritionFormat } from "./nutrition-format";
import type { DietMacros } from "./diet-plan";
import type { MealId } from "./meal-catalog";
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
  consumed: Partial<DietMacros>;
  goal?: DietMacros;
  /** Siguiente comida del plan sin registrar, con su aporte. */
  nextMeal?: { id: MealId; label: string; proteinG: number };
  waterMl: number;
  waterGoalMl: number | null;
}

export function pickSuggestion(input: SuggestionInput): DietSuggestion | null {
  const { goal, nextMeal, consumed } = input;
  if (goal && nextMeal && consumed.proteinG != null) {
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

export function dietMessage(
  suggestion: DietSuggestion | null,
  fmt: NutritionFormat,
  reason?: string,
) {
  if (!suggestion) return reason;
  const { t, format, ml } = fmt;

  return suggestion.kind === "protein"
    ? t(
        "Te faltan {gap} g de proteína hoy. Tu {meal} del plan aporta {protein} g.",
        {
          gap: format(suggestion.gapG),
          meal: t(suggestion.mealLabel).toLowerCase(),
          protein: format(suggestion.mealProteinG),
        },
      )
    : t("Llevas menos de la mitad del agua de hoy. Te faltan {amount}.", {
        amount: ml(suggestion.remainingMl),
      });
}
