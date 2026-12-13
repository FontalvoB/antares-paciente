import { logMeal, updateMeal } from "../../../services/program/nutrition-service";
import type { NutritionIntakePayload } from "../../../services/program/nutrition-service";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { markUploaded, uploadedMeal } from "./diet-store";
import type { MealValues } from "./diet-store";
import type { MealId } from "./meal-catalog";

const codes = { breakfast: "des", lunch: "alm", snack: "mer", dinner: "cen" } as const;

export function intakePayload(values: MealValues): NutritionIntakePayload {
  const { kcal, proteinG, carbsG, fatG, foodAnalysisId, items } = values;
  return {
    calories: kcal, proteinG, carbsG, fatG,
    fiberG: "fiberG" in values ? values.fiberG : null,
    ...(foodAnalysisId ? { source: "ai_photo", foodAnalysisId } : { source: "manual" }),
    items: items?.map(food => ({
      name: food.name,
      portion: `${food.amount} ${food.unit === "g" ? "g" : "u."}`,
      calories: food.values?.kcal ?? null,
      proteinG: food.values?.proteinG ?? null,
      carbsG: food.values?.carbsG ?? null,
      fatG: food.values?.fatG ?? null,
    })),
  };
}

// Una edición inmediata espera al POST. Un conflicto con otra fuente (Vita)
// nunca autoriza sustituir su registro con un PUT.
const writes = new Map<string, Promise<void>>();

export function syncMeal(account: string, date: string, id: MealId, values: MealValues) {
  const key = JSON.stringify([account, date, id]);
  const send = async () => {
    if (sessionUserId(getAccessToken()) !== account) return;
    const payload = intakePayload(values);
    if (uploadedMeal(date, id)) {
      await updateMeal(codes[id], date, payload, account);
    } else {
      await logMeal(codes[id], date, payload, crypto.randomUUID(), account);
    }
    if (sessionUserId(getAccessToken()) === account) markUploaded(date, id, values);
  };
  const next = (writes.get(key) ?? Promise.resolve()).then(send, send);
  writes.set(key, next);
  return next.finally(() => {
    if (writes.get(key) === next) writes.delete(key);
  });
}
