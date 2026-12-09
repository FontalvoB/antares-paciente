/**
 * Escaneo IA de comida (AWA-197) sobre el contrato existente
 * `POST /api/v1/foodai/analyze`. El servicio responde en una sola llamada:
 * las fases que ve el usuario son ESTIMADAS por tiempo y la UI lo dice.
 * Nada se registra sin confirmación: el resultado es un borrador editable.
 */
import type {
  DetectedFood,
  FoodAnalysisResult,
} from "../../../utils/foodAiApi";
import type { PhotoDraft } from "./diet-store";

/** Fases estimadas (copy + umbral en ms desde que empieza el análisis). */
export const SCAN_PHASES = [
  { label: "Enviando la foto", afterMs: 0 },
  { label: "Identificando alimentos", afterMs: 1500 },
  { label: "Calculando porciones", afterMs: 4000 },
] as const;

export function scanPhaseAt(elapsedMs: number) {
  let index = 0;
  SCAN_PHASES.forEach((phase, position) => {
    if (elapsedMs >= phase.afterMs) index = position;
  });
  return index;
}

/** Umbral de confianza: por debajo se va al registro manual. */
export const LOW_CONFIDENCE = 0.6;
export const HIGH_CONFIDENCE = 0.8;
/** "unknown": el servicio no devolvió alimentos con confianza (solo totales). */
export type ConfidenceLevel = "high" | "medium" | "low" | "unknown";

export interface ScanFood {
  name: string;
  confidence: number;
  /** Gramos estimados por el servicio (base para escalar). */
  baseGrams: number | null;
  grams: number | null;
  nutrition: DetectedFood["nutrition"];
}

/** Confianza global = mínima entre alimentos detectados (prudente: un alimento dudoso baja el total). */
export function analysisConfidence(
  analysis: FoodAnalysisResult,
): number | null {
  const values = analysis.foods
    .map((food) => food.confidence)
    .filter((value) => Number.isFinite(value));
  return values.length ? Math.min(...values) : null;
}

export function confidenceLevel(confidence: number | null): ConfidenceLevel {
  if (confidence === null) return "unknown";
  if (confidence < LOW_CONFIDENCE) return "low";
  return confidence >= HIGH_CONFIDENCE ? "high" : "medium";
}

export function scanFoods(
  analysis: FoodAnalysisResult,
  lang: "es" | "en",
): ScanFood[] {
  return analysis.foods.map((food) => {
    const grams =
      food.portion && Number.isFinite(food.portion.estimatedGrams)
        ? Math.round(food.portion.estimatedGrams)
        : null;
    return {
      name: lang === "en" ? (food.nameEn ?? food.name) : food.name,
      confidence: food.confidence,
      baseGrams: grams,
      grams,
      nutrition: food.nutritionStatus === "available" ? food.nutrition : null,
    };
  });
}

/** Solo se pueden ajustar porciones si TODOS los alimentos traen gramos y nutrición. */
export function canScalePortions(foods: readonly ScanFood[]) {
  return (
    foods.length > 0 &&
    foods.every(
      (food) => food.baseGrams && food.grams !== null && food.nutrition,
    )
  );
}

const round1 = (value: number) => String(Math.round(value * 10) / 10);

/** Borrador a partir de porciones ajustadas (escala lineal de la nutrición estimada). */
export function draftFromFoods(
  foods: readonly ScanFood[],
  fiberFallback = "",
): PhotoDraft {
  const totals = foods.reduce(
    (sum, food) => {
      if (!food.nutrition || !food.baseGrams || food.grams === null) return sum;
      const factor = food.grams / food.baseGrams;
      return {
        grams: sum.grams + food.grams,
        kcal: sum.kcal + food.nutrition.calories * factor,
        proteinG: sum.proteinG + food.nutrition.protein * factor,
        carbsG: sum.carbsG + food.nutrition.carbohydrates * factor,
        fatG: sum.fatG + food.nutrition.fat * factor,
        fiberG: sum.fiberG + food.nutrition.fiber * factor,
      };
    },
    { grams: 0, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
  );
  return {
    grams: round1(totals.grams),
    kcal: round1(totals.kcal),
    proteinG: round1(totals.proteinG),
    carbsG: round1(totals.carbsG),
    fatG: round1(totals.fatG),
    fiberG: totals.fiberG > 0 ? round1(totals.fiberG) : fiberFallback,
  };
}

export const PORTION_STEP_G = 10;
