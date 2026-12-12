/**
 * Aislamiento del diario de Nutrición por propietario (P0 de privacidad, 4.1).
 * Cuenta B no lee ni modifica datos de cuenta A; el historial heredado sin
 * propietario queda solo para el modo local sin cuenta y no se migra.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  addWaterServing,
  deleteDietMeal,
  dietStorageKey,
  LEGACY_DIET_KEY,
  listDietEntries,
  logDietMeal,
  mealsLoggedByDate,
  measuredTotals,
  readDietDay,
  saveDishChoice,
  savePhotoDraft,
  setDietSimplified,
  updateDietMeal,
  syncConfirmedIntake,
} from "../nutrition/diet-store";
import { pickSuggestion } from "../nutrition/diet-message";
import { localISODate } from "../state/wellness-home-store";

const TOKEN_KEY = "copp_access_token";
const today = new Date();
const date = localISODate(today);
const MEAL = { kcal: 400, proteinG: 25, carbsG: 45, fatG: 12 };

/** JWT sintético (sin firma válida): solo transporta la identidad local. */
function token(sub: string) {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "");
  return `${encode({ alg: "none" })}.${encode({ sub })}.firma`;
}
const signIn = (sub: string) => localStorage.setItem(TOKEN_KEY, token(sub));
const signOut = () => localStorage.removeItem(TOKEN_KEY);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("aislamiento por propietario", () => {
  it("deriva claves distintas por cuenta y la heredada sin sesión", () => {
    expect(dietStorageKey(null)).toBe(LEGACY_DIET_KEY);
    expect(dietStorageKey(token("a"))).not.toBe(dietStorageKey(token("b")));
    expect(dietStorageKey(token("a"))).not.toBe(LEGACY_DIET_KEY);
  });

  it("cuenta B no lee comidas, agua, borradores, elecciones ni historial de A", () => {
    signIn("paciente-a");
    logDietMeal(today, "breakfast", 0, MEAL, false);
    addWaterServing(today, 500);
    savePhotoDraft(today, "lunch", {
      grams: "",
      kcal: "300",
      proteinG: "",
      carbsG: "",
      fatG: "",
      fiberG: "",
    });
    saveDishChoice(today, "dinner", 1);
    setDietSimplified(true);

    signIn("paciente-b");
    const day = readDietDay(today, date);
    expect(day.eaten).toEqual({});
    expect(day.waterMl).toBe(0);
    expect(day.pending).toEqual({});
    expect(day.choices).toEqual({});
    expect(day.manualSimple).toBe(false);
    expect(listDietEntries()).toEqual([]);
    expect(mealsLoggedByDate()).toEqual({});
  });

  it("cuenta B no modifica ni borra datos de A", () => {
    signIn("paciente-a");
    logDietMeal(today, "breakfast", 0, MEAL, false);

    signIn("paciente-b");
    expect(deleteDietMeal(date, "breakfast", false)).toBeNull();
    expect(() =>
      updateDietMeal(date, "breakfast", {
        ...MEAL,
        kcal: 1,
        grams: null,
        fiberG: null,
      }),
    ).toThrow();
    logDietMeal(today, "lunch", 0, { ...MEAL, kcal: 700 }, false);

    signIn("paciente-a");
    const day = readDietDay(today, date);
    expect(day.eaten.breakfast?.values.kcal).toBe(400);
    expect(day.eaten.lunch).toBeUndefined();
    expect(listDietEntries()).toHaveLength(1);
  });

  it("no migra el historial heredado a una cuenta y lo conserva para el modo local", () => {
    signOut();
    logDietMeal(today, "breakfast", 0, MEAL);
    expect(localStorage.getItem(LEGACY_DIET_KEY)).not.toBeNull();

    signIn("paciente-a");
    expect(readDietDay(today, date).eaten).toEqual({});
    logDietMeal(today, "snack", 0, MEAL, false);

    signOut();
    const local = readDietDay(today, date);
    expect(local.eaten.breakfast?.values.kcal).toBe(400);
    expect(local.eaten.snack).toBeUndefined();
  });

  it("la sesión en sessionStorage tiene prioridad, como en auth", () => {
    signIn("paciente-a");
    sessionStorage.setItem(TOKEN_KEY, token("paciente-b"));
    logDietMeal(today, "breakfast", 0, MEAL, false);
    sessionStorage.clear();
    expect(readDietDay(today, date).eaten).toEqual({});
  });
});

it("relee el acumulado confirmado sin duplicarlo ni perder borradores o mezclar cuentas y fechas", () => {
  signIn("a");
  const draft = {
    grams: "",
    kcal: "",
    proteinG: "",
    carbsG: "",
    fatG: "",
    fiberG: "",
    items: [],
  };
  savePhotoDraft(today, "breakfast", draft);
  const snapshot = {
    todayLocalDate: date,
    todayTasks: [
      {
        taskCode: "nut",
        content: {
          nutritionIntakeLogs: [
            { localDate: date, mealCode: "agua", waterMl: 250 },
            {
              localDate: date,
              mealCode: "des",
              calories: 320,
              proteinG: 24,
              carbsG: 34,
              fatG: 10,
            },
            { localDate: "1999-12-31", mealCode: "cen", calories: 800 },
          ],
        },
      },
    ],
  } as Parameters<typeof syncConfirmedIntake>[2];
  expect(syncConfirmedIntake("a", date, snapshot)).toBe(true);
  expect(syncConfirmedIntake("a", date, snapshot)).toBe(false);
  expect(listDietEntries()).toHaveLength(1);
  expect(readDietDay(today, date)).toMatchObject({
    waterMl: 250,
    eaten: { breakfast: { values: { kcal: 320 } } },
    pending: { breakfast: draft },
  });
  addWaterServing(today, 150);
  syncConfirmedIntake("a", date, snapshot);
  expect(readDietDay(today, date).waterMl).toBe(400);
  signIn("b");
  expect(syncConfirmedIntake("a", date, snapshot)).toBe(false);
  expect(syncConfirmedIntake("b", "1999-12-31", snapshot)).toBe(false);
  expect(listDietEntries()).toEqual([]);
});

it("un día mixto conserva ceros medidos y omite totales y sugerencias sin datos", () => {
  signIn("a");
  const snapshot = {
    todayLocalDate: date,
    todayTasks: [
      {
        taskCode: "nut",
        content: {
          nutritionIntakeLogs: [
            {
              localDate: date,
              mealCode: "alm",
              calories: null,
              proteinG: null,
              carbsG: 0,
              fatG: 5,
            },
          ],
        },
      },
    ],
  } as Parameters<typeof syncConfirmedIntake>[2];
  syncConfirmedIntake("a", date, snapshot);
  expect(measuredTotals(listDietEntries(true))).toEqual({ carbsG: 0, fatG: 5 });
  expect(listDietEntries()[0].values).toMatchObject({
    kcal: null,
    proteinG: null,
  });
  logDietMeal(today, "breakfast", 0, MEAL, false);
  const consumed = measuredTotals(listDietEntries(true));
  expect(consumed).toEqual({ carbsG: 45, fatG: 17 });
  expect(
    pickSuggestion({
      now: today,
      consumed,
      goal: { ...MEAL, proteinG: 90 },
      nextMeal: { id: "dinner", label: "Cena", proteinG: 25 },
      waterMl: 0,
      waterGoalMl: null,
    }),
  ).toBeNull();
  const row = snapshot.todayTasks[0].content!.nutritionIntakeLogs![0];
  row.calories = 0;
  row.proteinG = 0;
  syncConfirmedIntake("a", date, snapshot);
  expect(measuredTotals(listDietEntries(true))).toEqual({ ...MEAL, fatG: 17 });
});
