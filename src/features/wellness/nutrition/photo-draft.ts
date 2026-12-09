/**
 * Borrador de valores nutricionales (texto editable) y su conversión a valores
 * confirmables. Compartido por escaneo, registro manual e historial.
 */
import type { FoodAnalysisResult } from "../../../utils/foodAiApi";
import type { PhotoDraft, PhotoEstimate } from "./diet-store";
import { fieldError } from "./manual-entry";

export const PHOTO_FIELDS = {
  grams: "Porción (g)",
  kcal: "Energía (kcal)",
  proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)",
  fatG: "Grasas (g)",
  fiberG: "Fibra (g)",
} as const;

export const PHOTO_KEYS = Object.keys(PHOTO_FIELDS) as (keyof PhotoDraft)[];
export const EMPTY_PHOTO: PhotoDraft = {
  grams: "",
  kcal: "",
  proteinG: "",
  carbsG: "",
  fatG: "",
  fiberG: "",
};

/** Valores confirmables; `null` mientras algún campo obligatorio sea inválido. */
export function parsePhoto(draft: PhotoDraft): PhotoEstimate | null {
  if (PHOTO_KEYS.some((key) => fieldError(key, draft[key]))) return null;
  const entries = PHOTO_KEYS.map((key) => {
    const raw = draft[key].trim().replace(",", ".");
    return [key, raw ? Number(raw) : null] as const;
  });
  return Object.fromEntries(entries) as unknown as PhotoEstimate;
}

/** Totales del servicio → borrador editable (solo números finitos y ≥ 0). */
export function draftFromAnalysis(
  analysis: FoodAnalysisResult,
): PhotoDraft | null {
  const { intake, summary, foods } = analysis;
  if (!intake && !summary) return null;
  const values = {
    kcal: intake?.calories ?? summary?.calories,
    proteinG: intake?.proteinG ?? summary?.protein,
    carbsG: intake?.carbsG ?? summary?.carbohydrates,
    fatG: intake?.fatG ?? summary?.fat,
    fiberG: intake?.fiberG ?? summary?.fiber,
    grams:
      foods.length &&
      foods.every((food) => Number.isFinite(food.portion?.estimatedGrams))
        ? foods.reduce(
            (total, food) => total + (food.portion?.estimatedGrams ?? 0),
            0,
          )
        : undefined,
  };
  const draft = { ...EMPTY_PHOTO };
  for (const key of PHOTO_KEYS) {
    const value = values[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      draft[key] = String(Math.round(value * 10) / 10);
    }
  }
  return draft;
}
