/**
 * Registro manual (AWA-198): búsqueda sobre el catálogo local de alimentos
 * (`FOODS`, el mismo que usa el plan; no hay endpoint de búsqueda), unidades,
 * totales y validación por campo del formulario de valores.
 */
import type { DietMacros } from "./diet-plan";
import type { FoodDraft, PhotoDraft, PhotoEstimate } from "./diet-store";
import { FOODS } from "./meal-catalog";
import type { FoodId } from "./meal-catalog";

export type FoodUnit = "g" | "unit";

export interface ManualItem {
  food: FoodId;
  unit: FoodUnit;
  /** Gramos si `unit` es "g"; unidades si es "unit". */
  amount: number;
}

export const GRAM_STEP = 10;
export const MAX_RESULTS = 8;

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Busca por nombre en español e inglés, sin tildes; prefijo primero, luego coincidencia parcial. */
export function searchFoods(query: string, limit = MAX_RESULTS): FoodId[] {
  const needle = normalize(query);
  if (!needle) return [];
  const ids = Object.keys(FOODS) as FoodId[];
  const score = (id: FoodId) => {
    const [es, en] = FOODS[id];
    const names = [normalize(es), normalize(en)];
    if (names.some((name) => name.startsWith(needle))) return 0;
    if (names.some((name) => name.includes(needle))) return 1;
    return -1;
  };
  return ids
    .map((id) => [id, score(id)] as const)
    .filter(([, rank]) => rank >= 0)
    .sort(
      (a, b) =>
        a[1] - b[1] || FOODS[a[0]][0].localeCompare(FOODS[b[0]][0], "es"),
    )
    .slice(0, limit)
    .map(([id]) => id);
}

/** Gramos por unidad del alimento (0 = solo se mide en gramos). */
export function unitGrams(food: FoodId) {
  return FOODS[food][7];
}

export function defaultItem(food: FoodId): ManualItem {
  return unitGrams(food) > 0
    ? { food, unit: "unit", amount: 1 }
    : { food, unit: "g", amount: 100 };
}

export function itemGrams(item: ManualItem) {
  return item.unit === "unit"
    ? item.amount * unitGrams(item.food)
    : item.amount;
}

export function stepItem(item: ManualItem, direction: 1 | -1): ManualItem {
  const step = item.unit === "unit" ? 1 : GRAM_STEP;
  const min = item.unit === "unit" ? 1 : GRAM_STEP;
  return { ...item, amount: Math.max(min, item.amount + direction * step) };
}

export function itemsTotals(
  items: readonly ManualItem[],
): DietMacros & { grams: number } {
  return items.reduce(
    (sum, item) => {
      const grams = itemGrams(item);
      const [, , kcal, protein, carbs, fat] = FOODS[item.food];
      return {
        grams: sum.grams + grams,
        kcal: sum.kcal + (kcal * grams) / 100,
        proteinG: sum.proteinG + (protein * grams) / 100,
        carbsG: sum.carbsG + (carbs * grams) / 100,
        fatG: sum.fatG + (fat * grams) / 100,
      };
    },
    { grams: 0, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
}

const round1 = (value: number) => String(Math.round(value * 10) / 10);

export function catalogDraft(
  item: ManualItem,
  lang: "es" | "en" = "es",
): FoodDraft {
  const { grams, kcal, proteinG, carbsG, fatG } = itemsTotals([item]);
  return {
    code: item.food,
    name: FOODS[item.food][lang === "en" ? 1 : 0],
    unit: item.unit,
    amount: item.amount,
    values: {
      grams: round1(grams),
      kcal: round1(kcal),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
      fiberG: "",
    },
  };
}

/** Convierte los totales de los alimentos en el borrador editable (fibra vacía: opcional). */
export function draftFromItems(items: readonly ManualItem[]): PhotoDraft {
  const totals = itemsTotals(items);
  return {
    items: items.map((item) => catalogDraft(item)),
    grams: items.length ? round1(totals.grams) : "",
    kcal: items.length ? round1(totals.kcal) : "",
    proteinG: items.length ? round1(totals.proteinG) : "",
    carbsG: items.length ? round1(totals.carbsG) : "",
    fatG: items.length ? round1(totals.fatG) : "",
    fiberG: "",
  };
}

export const OPTIONAL_FIELDS = [
  "grams",
  "fiberG",
] as const satisfies readonly (keyof PhotoEstimate)[];
export type FieldError = "required" | "number" | "negative" | "zero";

/** Error por campo; los opcionales vacíos son válidos. */
export function fieldError(
  key: keyof PhotoEstimate,
  raw: string,
): FieldError | null {
  const value = raw.trim().replace(",", ".");
  if (!value)
    return (OPTIONAL_FIELDS as readonly string[]).includes(key)
      ? null
      : "required";
  const number = Number(value);
  if (!Number.isFinite(number)) return "number";
  if (number < 0) return "negative";
  if (key === "kcal" && number === 0) return "zero";
  return null;
}

export const FIELD_ERROR_COPY: Record<FieldError, string> = {
  required: "Campo obligatorio.",
  number: "Escribe un número.",
  negative: "No puede ser negativo.",
  zero: "La energía debe ser mayor que 0.",
};
