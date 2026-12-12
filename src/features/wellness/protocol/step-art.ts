import cardio from "../../../assets/modules/exercise-cardio.webp";
import mobility from "../../../assets/modules/exercise-mobility.webp";
import strength from "../../../assets/modules/exercise-strength.webp";
import breakfast from "../../../assets/modules/meal-breakfast.webp";
import dinner from "../../../assets/modules/meal-dinner.webp";
import lunch from "../../../assets/modules/meal-lunch.webp";
import snack from "../../../assets/modules/meal-snack.webp";
import vitals from "../../../assets/explore/vitals.webp";
import chestOpen from "../../../assets/modules/step-chest-open.webp";
import chest from "../../../assets/modules/step-chest.webp";
import emotional from "../../../assets/modules/step-emotional.webp";
import type { ProtocolStepId } from "../state/wellness-home-store";

/** Familia de la sesión de hoy según su tipo (patrones C/K/H, M/R, F/P/L/J). */
export function exerciseArt(type?: string): string {
  const kind = (type ?? "").toLowerCase();
  if (/mobil|movil|recov|recup|rest|descanso|stretch/.test(kind))
    return mobility;
  if (/strength|fuerza|full|push|pull|legs|empuje|tir|piern/.test(kind))
    return strength;
  return cardio;
}

/** La comida que toca por la hora del día. */
export function mealArt(hour: number): string {
  if (hour < 11) return breakfast;
  if (hour < 15) return lunch;
  if (hour < 18) return snack;
  return dinner;
}

/** Ilustración 3D de cada paso (`src/assets/modules`, `explore`). */
export function stepArt(
  id: ProtocolStepId,
  context: { exerciseType?: string; hour?: number; open?: boolean } = {},
): string {
  if (id === "exercise") return exerciseArt(context.exerciseType);
  if (id === "diet") return mealArt(context.hour ?? new Date().getHours());
  if (id === "vitals") return vitals;
  if (id === "emotional") return emotional;
  return context.open ? chestOpen : chest;
}

/** Imágenes con fondo propio (no recortadas): la UI las muestra en círculo. */
export function isPhotoArt(src: string): boolean {
  return src === vitals;
}
