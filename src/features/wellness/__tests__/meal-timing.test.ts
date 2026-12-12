import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEAL_TIMES,
  parseMealTiming,
  pickNowMeal,
} from "../nutrition/meal-timing";
import type { MealId } from "../nutrition/meal-catalog";

const meals = (["breakfast", "lunch", "snack", "dinner"] as MealId[]).map(
  (id) => ({ id }),
);
const at = (h: number, m = 0) => new Date(2026, 11, 11, h, m);

describe("horario de comidas (N2)", () => {
  it("lee el horario del plan si trae una hora por comida en orden", () => {
    expect(parseMealTiming("07:00, 12:00, 15:30, 19:00").snack).toBe("15:30");
    expect(
      parseMealTiming(
        "Desayuno 6:30 · almuerzo 13:00 · onces 16:00 · cena 20:00",
      ).breakfast,
    ).toBe("06:30");
  });

  it("usa el horario por defecto si el texto no sirve", () => {
    expect(parseMealTiming(null)).toBe(DEFAULT_MEAL_TIMES);
    expect(parseMealTiming("3 comidas al día")).toBe(DEFAULT_MEAL_TIMES);
    expect(parseMealTiming("19:00, 12:00, 15:30, 07:00")).toBe(
      DEFAULT_MEAL_TIMES,
    );
  });

  it("elige la última comida pendiente cuya hora llegó, sin quedarse en una saltada", () => {
    const none = () => false;
    expect(pickNowMeal(meals, none, at(6), DEFAULT_MEAL_TIMES)?.id).toBe(
      "breakfast",
    );
    expect(pickNowMeal(meals, none, at(11, 40), DEFAULT_MEAL_TIMES)?.id).toBe(
      "lunch",
    );
    expect(pickNowMeal(meals, none, at(21), DEFAULT_MEAL_TIMES)?.id).toBe(
      "dinner",
    );
  });

  it("si lo que ya tocaba está registrado, muestra la siguiente pendiente; sin pendientes, nada", () => {
    const eaten = (ids: MealId[]) => (id: MealId) => ids.includes(id);
    expect(
      pickNowMeal(meals, eaten(["breakfast"]), at(8), DEFAULT_MEAL_TIMES)?.id,
    ).toBe("lunch");
    expect(
      pickNowMeal(
        meals,
        eaten(["breakfast", "lunch", "snack", "dinner"]),
        at(8),
        DEFAULT_MEAL_TIMES,
      ),
    ).toBeUndefined();
  });
});
