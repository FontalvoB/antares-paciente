// Escenarios de Nutrición (UX_MAP.md §Nutrición). Se instalan sobre
// `installFixture` (kan173) con rutas de página, que tienen prioridad sobre las
// del contexto: menú de hoy del Motor (includeMenu), plan de 30 días del equipo,
// diario local de la cuenta y análisis de fotos.
//
//   vacio         día 40, ninguna comida ni agua
//   parcial       desayuno y almuerzo registrados, 1 L de agua
//   completo      las 4 comidas registradas
//   agua          agua completa (2,8 L) con 2 comidas
//   vencido       plan de 30 días con endDate pasada (como la cuenta real)
//   sin-plan      sin plan del Motor ni plan del equipo (404)
//   foto          el análisis de la foto tarda 8 s (analizando)
//   foto-fallida  el análisis de la foto falla (502)
//   error         el plan del Motor falla (500)
//   lento         el plan del Motor tarda 6 s (carga)
//   sin-conexion  carga bien y luego se pierde la red (el spec la corta)

const USER_ID = "11111111-1111-4111-8111-111111111111";
const text = (es, en) => ({ es, en });
const technique = { n: "QA", s: ["QA"], b: "QA", m: "QA", e: "QA", h: "QA" };
const session = text("Marcha suave", "Gentle walk");

export function isoInBogota(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(date);
}

const NUTRITION = { kcal: 2060, proteinG: 120, carbsG: 240, fatG: 68, fiberG: 30, waterMl: 2800 };

// 4 franjas que reparten las kcal 25/35/15/25 %, con 2 opciones cada una.
const MENU = [
  ["breakfast", "Desayuno", "Breakfast", 515, [
    ["Arepa con huevo y aguacate", "Arepa with egg and avocado", 30, 52, 20, [["arepa", "Arepa de maíz", "Corn arepa", 90], ["egg", "Huevo", "Egg", 100], ["avocado", "Aguacate", "Avocado", 50]]],
    ["Avena con banano y nueces", "Oatmeal with banana and walnuts", 22, 70, 16, [["oats", "Avena", "Oats", 70], ["banana", "Banano", "Banana", 100], ["walnut", "Nueces", "Walnuts", 15]]],
  ]],
  ["lunch", "Almuerzo", "Lunch", 721, [
    ["Pechuga a la plancha con arroz y ensalada", "Grilled chicken with rice and salad", 48, 80, 18, [["chicken", "Pechuga de pollo", "Chicken breast", 160], ["rice", "Arroz", "Rice", 150], ["salad", "Ensalada verde", "Green salad", 120]]],
    ["Lentejas con arroz y plátano", "Lentils with rice and plantain", 32, 110, 12, [["lentils", "Lentejas", "Lentils", 180], ["rice", "Arroz", "Rice", 100], ["plantain", "Plátano maduro", "Ripe plantain", 80]]],
  ]],
  ["snack", "Merienda", "Snack", 309, [
    ["Yogur griego con fresas", "Greek yogurt with strawberries", 18, 30, 8, [["yogurt", "Yogur griego", "Greek yogurt", 170], ["strawberry", "Fresas", "Strawberries", 100]]],
    ["Manzana con mantequilla de maní", "Apple with peanut butter", 8, 34, 14, [["apple", "Manzana", "Apple", 150], ["peanut", "Mantequilla de maní", "Peanut butter", 20]]],
  ]],
  ["dinner", "Cena", "Dinner", 515, [
    ["Salmón al horno con papa y verduras", "Baked salmon with potato and vegetables", 36, 38, 22, [["salmon", "Salmón", "Salmon", 130], ["potato", "Papa", "Potato", 150], ["veg", "Verduras al vapor", "Steamed vegetables", 120]]],
    ["Tortilla de huevo con espinaca", "Spinach omelette", 30, 20, 24, [["egg", "Huevo", "Egg", 150], ["spinach", "Espinaca", "Spinach", 80], ["bread", "Pan integral", "Whole-wheat bread", 40]]],
  ]],
];

function mealPlan() {
  const options = (kcal, dishes) => dishes.map(([es, en, protein, carbs, fat, items], index) => ({
    id: index + 1,
    name: text(es, en),
    totals: { kcal, protein, carbs, fat },
    items: items.map(([food, ies, ien, grams]) => ({ food, name: text(ies, ien), grams })),
  }));
  const meals = MENU.map(([id, es, en, kcal, dishes]) => ({ id, name: text(es, en), targetKcal: kcal, options: options(kcal, dishes) }));
  const totals = meals.reduce((sum, meal) => {
    const first = meal.options[0].totals;
    return { kcal: sum.kcal + first.kcal, protein: sum.protein + first.protein, carbs: sum.carbs + first.carbs, fat: sum.fat + first.fat };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  return { vegetarian: false, dairyFree: false, simplified: false, totals, meals };
}

/** Valores del plato 1 de una franja, como los guarda «Lo comí». */
function eatenValues(id) {
  const [, , , kcal, [[, , proteinG, carbsG, fatG]]] = MENU.find(([mealId]) => mealId === id);
  return { kcal, proteinG, carbsG, fatG };
}

const SCENARIOS = {
  vacio: { meals: [], waterMl: 0 },
  parcial: { meals: ["breakfast", "lunch"], waterMl: 1000 },
  completo: { meals: ["breakfast", "lunch", "snack", "dinner"], waterMl: 2250 },
  agua: { meals: ["breakfast", "lunch"], waterMl: 2800 },
  vencido: { meals: ["breakfast"], waterMl: 500, planEndOffset: -7 },
  "sin-plan": { meals: [], waterMl: 0, noPlan: true },
  foto: { meals: ["breakfast"], waterMl: 500, photoDelayMs: 8000 },
  "foto-fallida": { meals: ["breakfast"], waterMl: 500, photoFail: true },
  error: { meals: [], waterMl: 0, fail: true },
  lento: { meals: [], waterMl: 0, delayMs: 6000 },
  "sin-conexion": { meals: ["breakfast"], waterMl: 500 },
};

export const NUTRITION_SCENARIOS = Object.keys(SCENARIOS);

export async function installNutritionScenario(page, scenario) {
  const state = SCENARIOS[scenario];
  if (!state) throw new Error(`Escenario desconocido: ${scenario}`);
  const localDate = isoInBogota(0);
  const today = 40;

  // Diario local de la cuenta: comidas con los macros del plan y agua.
  await page.addInitScript(
    ({ key, date, eaten, waterMl }) => {
      localStorage.setItem(key, JSON.stringify({
        simplified: false,
        days: { [date]: { eaten, choices: {}, waterMl, pending: {} } },
      }));
    },
    {
      key: `wellness.diet.v1:${USER_ID}`,
      date: localDate,
      eaten: Object.fromEntries(state.meals.map((id, index) => [
        id, { values: eatenValues(id), loggedAt: `${localDate}T${String(7 + index * 4).padStart(2, "0")}:15:00-05:00` },
      ])),
      waterMl: state.waterMl,
    },
  );

  await page.route("**/api/v1/people/me/plan**", async (route) => {
    if (state.noPlan) return route.fulfill({ status: 404, json: {} });
    if (state.fail) return route.fulfill({ status: 500, json: {} });
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    return route.fulfill({
      json: {
        today,
        todayLocalDate: localDate,
        timeZoneId: "America/Bogota",
        startDate: isoInBogota(1 - today),
        status: { state: "active" },
        real: true,
        streak: 6,
        logStatus: "open",
        why: [text("Hoy entrenas: el almuerzo trae más carbohidrato para rendir.", "Training day: lunch brings more carbs so you can perform.")],
        engine_ver: "qa",
        params_version: 1,
        sync: { personId: "22222222-2222-4222-8222-222222222222", logs: [], events: [] },
        exercise: {
          type: "cardio", name: session, week: 6, level: 1, minutes: 20, deload: false,
          phase: { name: session, level: 1 }, nextUnlocks: [],
          items: [{ id: "qa-walk", minutes: 20, lowImpact: true, description: session, guide: { es: technique, en: technique }, strength: null }],
        },
        nutrition: NUTRITION,
        mealPlan: mealPlan(),
      },
    });
  });

  await page.route("**/api/v1/me/nutrition-plan**", (route) => {
    if (state.noPlan) return route.fulfill({ status: 404, json: {} });
    const path = new URL(route.request().url()).pathname;
    const endOffset = state.planEndOffset ?? 20;
    const end = isoInBogota(endOffset);
    const start = isoInBogota(endOffset - 29);
    if (path.endsWith("/status")) {
      return route.fulfill({
        json: { status: endOffset >= 0 ? "active" : "expired", durationDays: 30, startDate: start, endDate: end,
          currentDay: endOffset >= 0 ? 30 - endOffset : 30, todayLocalDate: isoInBogota(0), planId: "qa-plan", revision: 1 },
      });
    }
    return route.fulfill({
      json: {
        id: "qa-plan",
        name: "Plan de alimentación · ciclo 1",
        durationDays: 30,
        startDate: start,
        endDate: end,
        // Tras endDate el backend sigue diciendo Active con currentDay fijo en 30.
        status: "Active",
        currentDay: endOffset >= 0 ? 30 - endOffset : 30,
        dailyCalorieTarget: NUTRITION.kcal,
        dailyProteinTarget: NUTRITION.proteinG,
        dailyCarbsTarget: NUTRITION.carbsG,
        dailyFatTarget: NUTRITION.fatG,
        dailyFiberTarget: NUTRITION.fiberG,
        dailyWaterMl: NUTRITION.waterMl,
        mealTiming: "07:00, 12:00, 15:30, 19:00",
        // N16: menú del equipo como llega del ERP (texto libre sin código de alimento).
        meals: [
          { mealType: "Desayuno", description: "Huevos con aguacate y pan integral", foods: "Huevo entero 100 g · ≈ 2 huevos; Pan integral 100% 60 g · ≈ 2 rebanadas; Aguacate 50 g; Papaya 185 g", calories: 551, proteinG: 27, carbsG: 64, fatG: 21, fiberG: 13, suggestedTime: "07:00", sortOrder: 1 },
          { mealType: "Almuerzo", description: "Lentejas con pavo y vegetales", foods: "Lentejas cocidas 180 g; Pechuga de pavo 120 g; Arroz integral 100 g; Ensalada de tomate y pepino 150 g", calories: 620, proteinG: 48, carbsG: 70, fatG: 12, fiberG: 14, suggestedTime: "12:00", sortOrder: 2 },
          { mealType: "Merienda", description: "Hummus con zanahoria y gelatina", foods: "Hummus 60 g; Zanahoria 100 g; Gelatina sin azúcar 1 taza", calories: 227, proteinG: 9, carbsG: 22, fatG: 10, fiberG: 6, suggestedTime: "15:30", sortOrder: 3 },
          { mealType: "Cena", description: "Tilapia con vegetales y camote", foods: "Tilapia 150 g; Camote 150 g; Brócoli al vapor 120 g; Aceite de oliva 5 ml", calories: 517, proteinG: 40, carbsG: 45, fatG: 12, fiberG: 8, suggestedTime: "19:00", sortOrder: 4 },
        ],
      },
    });
  });

  await page.route("**/api/v1/foodai/analyze**", async (route) => {
    if (state.photoFail) return route.fulfill({ status: 502, json: { message: "upstream" } });
    if (state.photoDelayMs) await new Promise((resolve) => setTimeout(resolve, state.photoDelayMs));
    // Contrato de POST /api/v1/foodai/analyze (FoodAnalysisResult): dos alimentos
    // con porción y nutrición, y los totales listos para registrar en `intake`.
    const food = (name, grams, calories, protein, carbohydrates, fat, fiber) => ({
      name, nameEn: null, nutritionSource: "usda", confidence: 0.86,
      boundingBox: { x: 0, y: 0, width: 1, height: 1 }, segmentation: null,
      portion: { portionSize: "medium", estimatedGrams: grams, minGrams: grams - 30, maxGrams: grams + 30, confidence: 0.8, method: "qa" },
      nutrition: { calories, protein, carbohydrates, fat, fiber, sugar: null, sodium: null },
      nutritionRange: null, nutritionStatus: "available", source: "qa", sourceVersion: null, sourceId: null,
    });
    return route.fulfill({
      json: {
        provider: "llm", analysisId: "qa-analysis", status: "completed", modelVersion: "qa",
        segModelVersion: "qa", classifierVersion: "qa", inferenceTimeMs: 900,
        foods: [food("Pechuga de pollo", 150, 248, 46, 0, 5, 0), food("Arroz blanco", 200, 362, 7, 80, 1, 1)],
        summary: { calories: 610, protein: 53, carbohydrates: 80, fat: 6, fiber: 1, sugar: null, sodium: null },
        summaryRange: null,
        intake: { calories: 610, proteinG: 53, carbsG: 80, fatG: 6, fiberG: 1 },
      },
    });
  });
}
