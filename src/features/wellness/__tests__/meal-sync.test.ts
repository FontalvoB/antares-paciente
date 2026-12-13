import { beforeEach, expect, it, vi } from "vitest";
import { apiFetch } from "../../../utils/apiClient";
import { syncMeal, intakePayload } from "../nutrition/meal-sync";
import { deleteDietMeal, listDietEntries, logDietMeal, syncConfirmedIntake, uploadedMeal, updateDietMeal } from "../nutrition/diet-store";
import { localISODate } from "../state/wellness-home-store";

vi.mock("../../../utils/apiClient", () => ({ apiFetch: vi.fn() }));
const request = vi.mocked(apiFetch);
const today = new Date();
const date = localISODate(today);
const login = (sub: string) =>
  localStorage.setItem("copp_access_token", "x." + btoa(JSON.stringify({ sub })) + ".x");
const totals = { kcal: 300, proteinG: 16, fatG: 10, carbsG: 32 };
const meal = {
  ...totals,
  items: [
    { name: "Avena", amount: 125, unit: "g" as const, values: null },
    { name: "Huevo", amount: 1, unit: "unit" as const,
      values: { kcal: 80, proteinG: 6, carbsG: 0, fatG: 5, grams: 60, fiberG: null } },
  ],
};
beforeEach(() => {
  localStorage.clear();
  login("a");
  request.mockReset().mockResolvedValue({});
});

it("serializa el detalle y conserva los ceros, la foto y el orden de edición", async () => {
  const analysis = { ...meal, foodAnalysisId: crypto.randomUUID() };
  await Promise.all([
    syncMeal("a", date, "breakfast", analysis),
    syncMeal("a", date, "breakfast", { ...analysis, kcal: 310 }),
  ]);
  expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(["POST", "PUT"]);
  expect(request.mock.calls[0][1]).toMatchObject({
    expectedUserId: "a",
    body: {
      mealCode: "des", localDate: date, clientRequestId: expect.any(String),
      intake: {
        source: "ai_photo", foodAnalysisId: analysis.foodAnalysisId, calories: 300,
        items: [
          { name: "Avena", portion: "125 g", calories: null, proteinG: null },
          { name: "Huevo", portion: "1 u.", calories: 80, carbsG: 0 },
        ],
      },
    },
  });
  expect(request.mock.calls[1][1]).toMatchObject({ body: { intake: { calories: 310 } } });
  expect(intakePayload(meal).source).toBe("manual");
});

it("conserva el diario si falla la red y evita sustituir registros ajenos", async () => {
  logDietMeal(today, "breakfast", 0, meal, false);
  request.mockRejectedValueOnce(new Error("offline"));
  await expect(syncMeal("a", date, "breakfast", meal)).rejects.toThrow("offline");
  expect(listDietEntries()[0].values).toEqual(meal);
  expect(uploadedMeal(date, "breakfast")).toBe(false);
  request.mockRejectedValueOnce(new Error("HABIT_ALREADY_LOGGED"));
  await expect(syncMeal("a", date, "breakfast", meal)).rejects.toThrow("HABIT_ALREADY_LOGGED");
  expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(["POST", "POST"]);
});

it("no acredita la respuesta ni envía la edición a otra cuenta", async () => {
  request.mockImplementationOnce(async () => { login("b"); return {}; });
  await Promise.all([syncMeal("a", date, "lunch", meal), syncMeal("a", date, "lunch", meal)]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(uploadedMeal(date, "lunch")).toBe(false);
});

it("conserva las porciones libres de Vita y respeta el borrado local tras refrescar", async () => {
  const items = [{ name: "Fresas", portion: "½ taza", calories: null, fatG: 0 }];
  const snapshot = { todayLocalDate: date, todayTasks: [{ taskCode: "nut", content: {
    nutritionIntakeLogs: ["des", "alm"].map(mealCode => ({ mealCode, localDate: date, items })),
  } }] } as Parameters<typeof syncConfirmedIntake>[2];
  logDietMeal(today, "breakfast", 0, meal, false);
  await syncMeal("a", date, "breakfast", meal);
  deleteDietMeal(date, "breakfast", false);
  syncConfirmedIntake("a", date, snapshot);
  expect(syncConfirmedIntake("a", date, snapshot)).toBe(false);
  expect(listDietEntries()).toMatchObject([{ id: "lunch", confirmedItems: items }]);
});

it("no quita el aviso local al llegar una respuesta anterior ni al fallar una edición", async () => {
  login("a");
  logDietMeal(today, "breakfast", 0, meal, false);
  const edited = { ...meal, kcal: 305 };
  const first = syncMeal("a", date, "breakfast", meal);
  updateDietMeal(date, "breakfast", edited);
  await first;
  expect(listDietEntries()[0].localOnly).toBe(true);
  request.mockRejectedValueOnce(new Error("offline"));
  await expect(syncMeal("a", date, "breakfast", edited)).rejects.toThrow("offline");
  expect(listDietEntries()[0].localOnly).toBe(true);
  await syncMeal("a", date, "breakfast", edited);
  expect(listDietEntries()[0].localOnly).toBe(false);
});

it("impide editar desde un diálogo antiguo si la toma ya está confirmada por Vita", () => {
  const snapshot = { todayLocalDate: date, todayTasks: [{ taskCode: "nut", content: {
    nutritionIntakeLogs: [{ mealCode: "des", localDate: date, calories: 123 }],
  } }] } as Parameters<typeof syncConfirmedIntake>[2];
  syncConfirmedIntake("a", date, snapshot);
  expect(() => updateDietMeal(date, "breakfast", meal)).toThrow();
  expect(listDietEntries()[0].values.kcal).toBe(123);
});
