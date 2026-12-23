import { beforeEach, describe, expect, it } from "vitest";
import {
  buildDietDay,
  swapAlternatives,
  SWAP_KCAL_TOLERANCE,
} from "../nutrition/diet-plan";
import {
  addWaterServing,
  deleteDietMeal,
  listDietEntries,
  logDietMeal,
  mealsLoggedByDate,
  readDietDay,
  restoreDietMeal,
  saveDishChoice,
  updateDietMeal,
} from "../nutrition/diet-store";
import { adherenceGrid, historySummary } from "../nutrition/nutrition-history";
import {
  readNutritionTab,
  writeNutritionTab,
} from "../nutrition/nutrition-tab";
import {
  pickSuggestion,
} from "../nutrition/diet-message";
import {
  defaultItem,
  draftFromItems,
  fieldError,
  itemsTotals,
  searchFoods,
  stepItem,
} from "../nutrition/manual-entry";
import {
  analysisConfidence,
  canScalePortions,
  confidenceLevel,
  draftFromFoods,
  scanFoods,
  scanPhaseAt,
} from "../nutrition/scan-result";
import {
  loadProtocolHistory,
  localISODate,
} from "../state/wellness-home-store";
import type { FoodAnalysisResult } from "../../../utils/foodAiApi";

const TARGETS = {
  kcal: 1660,
  proteinG: 115,
  carbsG: 201,
  fatG: 44,
  waterMl: 2500,
};
const PREFS = { vegetarian: false, dairyFree: false };
const MEAL = { kcal: 400, proteinG: 25, carbsG: 45, fatG: 12 };

beforeEach(() => localStorage.clear());

describe("pestaña en la URL", () => {
  it("lee valores válidos y cae al valor por defecto con valores desconocidos", () => {
    expect(readNutritionTab("hoy", "?tab=plan")).toBe("plan");
    expect(readNutritionTab("hoy", "?tab=xx")).toBe("hoy");
    expect(readNutritionTab("plan", "")).toBe("plan");
  });

  it("escribe con replaceState conservando otros parámetros", () => {
    window.history.replaceState(null, "", "/?wellnessJourney=1");
    const before = window.history.length;
    writeNutritionTab("historial");
    expect(window.location.search).toBe("?wellnessJourney=1&tab=historial");
    expect(window.history.length).toBe(before);
    expect(readNutritionTab()).toBe("historial");
  });
});

describe("diario: agua y edición del historial", () => {
  it("suma cantidades de agua elegidas y rechaza valores fuera de rango", () => {
    const today = new Date();
    addWaterServing(today, 150);
    addWaterServing(today, 500);
    addWaterServing(today);
    expect(readDietDay(today, localISODate(today)).waterMl).toBe(900);
    expect(() => addWaterServing(today, 0)).toThrow(RangeError);
    expect(() => addWaterServing(today, 5000)).toThrow(RangeError);
    // Un toque puede llenar los 12 vasos de una vez (3000 ml), no más.
    expect(() => addWaterServing(today, 3001)).toThrow(RangeError);
    addWaterServing(today, 3000);
    expect(readDietDay(today, localISODate(today)).waterMl).toBe(3900);
  });

  it("lista, corrige, elimina y restaura registros manteniendo el protocolo coherente", () => {
    const today = new Date();
    const date = localISODate(today);
    logDietMeal(today, "breakfast", 1, MEAL);
    logDietMeal(today, "lunch", 0, { ...MEAL, kcal: 600 });
    expect(listDietEntries().map((entry) => entry.id)).toEqual([
      "lunch",
      "breakfast",
    ]);
    expect(listDietEntries()[0].loggedAt).toBeTruthy();
    expect(mealsLoggedByDate()[date]).toBe(2);

    updateDietMeal(date, "lunch", { ...MEAL, kcal: 620 });
    expect(readDietDay(today, date).eaten.lunch?.values.kcal).toBe(620);

    const removed = deleteDietMeal(date, "lunch");
    expect(removed?.values.kcal).toBe(620);
    expect(loadProtocolHistory()[date]).toEqual(["diet"]);
    const last = deleteDietMeal(date, "breakfast");
    expect(mealsLoggedByDate()[date]).toBe(0);
    expect(loadProtocolHistory()[date]).toEqual([]);

    restoreDietMeal(last!);
    expect(readDietDay(today, date).eaten.breakfast?.values).toEqual(MEAL);
    expect(readDietDay(today, date).choices.breakfast).toBe(1);
    expect(loadProtocolHistory()[date]).toEqual(["diet"]);
    expect(deleteDietMeal(date, "dinner")).toBeNull();
  });

  it("pagina 300+ registros sin perder orden", () => {
    const day = new Date(2026, 0, 1);
    for (let index = 0; index < 80; index++) {
      const current = new Date(day);
      current.setDate(day.getDate() + index);
      for (const id of ["breakfast", "lunch", "snack", "dinner"] as const)
        logDietMeal(current, id, 0, MEAL, false);
    }
    const entries = listDietEntries();
    expect(entries).toHaveLength(320);
    expect(entries[0].date > entries[319].date).toBe(true);
  });
});

describe("sustitución de platos", () => {
  it("ofrece hasta 3 alternativas deterministas dentro de ±10 % kcal y se conserva al persistir", () => {
    const today = new Date();
    const plan = buildDietDay(TARGETS, 3, PREFS);
    const meal = plan.meals[0];
    const alternatives = swapAlternatives(plan, "breakfast");
    expect(alternatives.length).toBeGreaterThan(0);
    expect(alternatives.length).toBeLessThanOrEqual(3);
    expect(swapAlternatives(plan, "breakfast")).toEqual(alternatives);
    for (const dish of alternatives) {
      expect(dish.option).not.toBe(meal.option);
      expect(Math.abs(dish.kcal - meal.kcal)).toBeLessThanOrEqual(
        meal.kcal * SWAP_KCAL_TOLERANCE,
      );
    }
    saveDishChoice(today, "breakfast", alternatives[0].option);
    const after = buildDietDay(
      TARGETS,
      3,
      PREFS,
      readDietDay(today, localISODate(today)).choices,
    );
    expect(after.meals[0].option).toBe(alternatives[0].option);
  });
});

describe("historial: adherencia", () => {
  it("arma 5 semanas lunes→domingo con hoy, futuro y nivel por comidas", () => {
    const today = new Date(2026, 11, 9); // miércoles
    const meals = {
      "2026-12-08": 4,
      "2026-12-07": 3,
      "2026-12-06": 1,
      "2026-12-09": 0,
    };
    const grid = adherenceGrid(meals, today, "2026-11-01");
    expect(grid).toHaveLength(5);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[4][0].date).toBe("2026-12-07");
    expect(grid[4][2]).toMatchObject({ date: "2026-12-09", isToday: true });
    expect(grid[4][3].isFuture).toBe(true);
    const summary = historySummary(grid, meals, today);
    expect(summary.streakDays).toBe(2);
    expect(summary.entries).toBe(8);
    expect(summary.adherencePct).toBeGreaterThan(0);
  });
});

describe("sugerencia de Vita", () => {
  const base = {
    now: new Date(2026, 11, 9, 10),
    consumed: { kcal: 300, proteinG: 20, carbsG: 30, fatG: 10 },
    waterMl: 0,
    waterGoalMl: 2000,
  };
  it("propone la siguiente comida cuando falta proteína y nunca menciona suplementos", () => {
    const suggestion = pickSuggestion({
      ...base,
      goal: { kcal: 1600, proteinG: 110, carbsG: 200, fatG: 50 },
      nextMeal: { id: "lunch", label: "Almuerzo", proteinG: 40 },
    });
    expect(suggestion).toEqual({
      kind: "protein",
      gapG: 90,
      meal: "lunch",
      mealLabel: "Almuerzo",
      mealProteinG: 40,
    });
    expect(JSON.stringify(suggestion)).not.toMatch(/creatina|suplement/i);
  });
  it("propone agua por la tarde si va por debajo de la mitad", () => {
    expect(pickSuggestion({ ...base, now: new Date(2026, 11, 9, 16) })).toEqual(
      { kind: "water", remainingMl: 2000 },
    );
    expect(pickSuggestion(base)).toBeNull();
  });
});

describe("registro manual", () => {
  it("busca sin tildes en español e inglés", () => {
    expect(searchFoods("platano")).toContain("platano");
    expect(searchFoods("salm")).toEqual(["salmon"]);
    expect(searchFoods("chicken")).toContain("chicken");
    expect(searchFoods("   ")).toEqual([]);
  });
  it("usa unidades cuando existen y calcula totales", () => {
    const egg = defaultItem("egg");
    expect(egg).toEqual({ food: "egg", unit: "unit", amount: 1 });
    expect(stepItem(egg, -1).amount).toBe(1);
    const rice = stepItem(defaultItem("rice"), 1);
    expect(rice).toEqual({ food: "rice", unit: "g", amount: 110 });
    expect(Math.round(itemsTotals([egg, rice]).kcal)).toBe(
      Math.round(143 * 0.5 + 130 * 1.1),
    );
    expect(draftFromItems([egg]).fiberG).toBe("");
  });
  it("valida por campo y deja vacíos los opcionales", () => {
    expect(fieldError("grams", "")).toBeNull();
    expect(fieldError("fiberG", "")).toBeNull();
    expect(fieldError("kcal", "")).toBe("required");
    expect(fieldError("kcal", "0")).toBe("zero");
    expect(fieldError("proteinG", "-2")).toBe("negative");
    expect(fieldError("carbsG", "abc")).toBe("number");
    expect(fieldError("fatG", "4,5")).toBeNull();
  });
});

describe("escaneo IA", () => {
  const analysis = (confidence: number): FoodAnalysisResult => ({
    analysisId: "a",
    status: "done",
    modelVersion: "",
    segModelVersion: "",
    classifierVersion: "",
    inferenceTimeMs: 0,
    summary: null,
    summaryRange: null,
    intake: null,
    foods: [
      {
        name: "Arroz",
        nameEn: "Rice",
        confidence,
        boundingBox: { x: 0, y: 0, width: 1, height: 1 },
        segmentation: null,
        portion: {
          portionSize: "",
          estimatedGrams: 100,
          minGrams: 80,
          maxGrams: 120,
          confidence,
          method: "",
        },
        nutrition: {
          calories: 130,
          protein: 2.7,
          carbohydrates: 28,
          fat: 0.3,
          fiber: 0.4,
          sugar: null,
          sodium: null,
        },
        nutritionRange: null,
        nutritionStatus: "available",
        source: null,
        sourceVersion: null,
        sourceId: null,
      },
    ],
  });
  it("las fases son estimadas por tiempo", () => {
    expect(scanPhaseAt(0)).toBe(0);
    expect(scanPhaseAt(2000)).toBe(1);
    expect(scanPhaseAt(9000)).toBe(2);
  });
  it("clasifica la confianza y escala porciones", () => {
    expect(confidenceLevel(analysisConfidence(analysis(0.9)))).toBe("high");
    expect(confidenceLevel(analysisConfidence(analysis(0.7)))).toBe("medium");
    expect(confidenceLevel(analysisConfidence(analysis(0.4)))).toBe("low");
    expect(confidenceLevel(null)).toBe("unknown");
    const foods = scanFoods(analysis(0.9), "en");
    expect(foods[0].name).toBe("Rice");
    expect(canScalePortions(foods)).toBe(true);
    expect(draftFromFoods([{ ...foods[0], grams: 200 }]).kcal).toBe("260");
  });
});
