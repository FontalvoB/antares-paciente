/**
 * Borrador de valores nutricionales (texto editable) y su conversión a valores
 * confirmables. Compartido por escaneo, registro manual e historial.
 */
import type { FoodAnalysisResult } from "../../../utils/foodAiApi";
import type {
  FoodDraft,
  LoggedFood,
  MacroDraft,
  PhotoDraft,
  PhotoEstimate,
} from "./diet-store";
import { fieldError } from "./manual-entry";

export const PHOTO_FIELDS = {
  grams: "Porción (g)",
  kcal: "Energía (kcal)",
  proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)",
  fatG: "Grasas (g)",
  fiberG: "Fibra (g)",
} as const;

export const PHOTO_KEYS = Object.keys(PHOTO_FIELDS) as (keyof MacroDraft)[];
export const EMPTY_PHOTO: PhotoDraft = {
  grams: "",
  kcal: "",
  proteinG: "",
  carbsG: "",
  fatG: "",
  fiberG: "",
};

/** Valores confirmables; `null` mientras algún campo obligatorio sea inválido. */
function parseMacros(draft: MacroDraft): PhotoEstimate | null {
  if (PHOTO_KEYS.some((key) => fieldError(key, draft[key]))) return null;
  const entries = PHOTO_KEYS.map((key) => {
    const raw = draft[key].trim().replace(",", ".");
    return [key, raw ? Number(raw) : null] as const;
  });
  return Object.fromEntries(entries) as unknown as PhotoEstimate;
}

const decimal = (n: number) => String(Math.round(n * 10) / 10);
export function asDraft(values: Partial<PhotoEstimate>): MacroDraft {
  const result = { ...EMPTY_PHOTO };
  for (const key of PHOTO_KEYS) {
    const n = values[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0)
      result[key] = decimal(n);
  }
  return result;
}

/** Nunca se suman campos vacíos como si el usuario hubiera introducido cero. */
export function mealDraft(items: FoodDraft[]): PhotoDraft {
  const result: PhotoDraft = { ...EMPTY_PHOTO, items };
  for (const key of PHOTO_KEYS) {
    const raw = items.map((item) => item.values[key].trim().replace(",", "."));
    if (raw.length && raw.every((v) => v && Number.isFinite(Number(v)))) {
      result[key] = decimal(raw.reduce((total, v) => total + Number(v), 0));
    }
  }
  return result;
}

export function parsePhoto(
  draft: PhotoDraft,
): (PhotoEstimate & { items?: LoggedFood[] }) | null {
  const totals = parseMacros(draft);
  if (!totals || !draft.items) return totals;
  const items: LoggedFood[] = [];
  for (const item of draft.items) {
    const values = parseMacros(item.values);
    if (!item.name.trim() || !values?.grams || values.grams <= 0) return null;
    items.push({
      ...item,
      name: item.name.trim(),
      values,
      amount: item.unit === "g" ? values.grams : item.amount,
    });
  }
  return items.length ? { ...totals, items } : null;
}

export function resizeFood(item: FoodDraft, amount: number): FoodDraft {
  const previous =
    item.unit === "unit"
      ? item.amount
      : Number(item.values.grams.replace(",", "."));
  if (!previous || amount <= 0) return item;
  const values = { ...item.values };
  for (const key of PHOTO_KEYS) {
    const raw = values[key].trim().replace(",", ".");
    if (raw && Number.isFinite(Number(raw)))
      values[key] = decimal((Number(raw) * amount) / previous);
  }
  return { ...item, amount, values };
}

/** Totales del servicio → borrador editable (solo números finitos y ≥ 0). */
export function draftFromAnalysis(
  analysis: FoodAnalysisResult,
  lang: "es" | "en" = "es",
): PhotoDraft | null {
  const { intake, summary, foods } = analysis;
  if (!intake && !summary && !foods.length) return null;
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
  const items: FoodDraft[] = foods.map((food) => {
    const grams = food.portion?.estimatedGrams;
    const n = food.nutritionStatus === "available" ? food.nutrition : null;
    return {
      name: lang === "en" ? (food.nameEn ?? food.name) : food.name,
      unit: "g",
      amount: grams ?? 0,
      values:
        !n && foods.length === 1
          ? { ...draft }
          : asDraft({
              grams,
              kcal: n?.calories,
              proteinG: n?.protein,
              carbsG: n?.carbohydrates,
              fatG: n?.fat,
              fiberG: n?.fiber,
            }),
    };
  });
  if (!items.length)
    items.push({ name: "", amount: 0, unit: "g", values: { ...draft } });
  return foods.length ? mealDraft(items) : { ...draft, items };
}
