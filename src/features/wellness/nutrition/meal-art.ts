import breakfast from "../../../assets/modules/meal-breakfast.webp";
import dinner from "../../../assets/modules/meal-dinner.webp";
import lunch from "../../../assets/modules/meal-lunch.webp";
import snack from "../../../assets/modules/meal-snack.webp";
import type { MealId } from "./meal-catalog";

/** Ilustración de cada comida del día (módulo Nutrición). */
export const MEAL_ART: Record<MealId, string> = {
  breakfast,
  lunch,
  snack,
  dinner,
};
