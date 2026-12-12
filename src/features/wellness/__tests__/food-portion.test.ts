import { describe, expect, it } from "vitest";
import { foodKcal, foodPortion } from "../nutrition/food-portion";

describe("foodPortion", () => {
  it("cuenta por unidad los alimentos que la tienen", () => {
    expect(foodPortion("egg", 100)).toEqual({ kind: "units", count: 2, noun: "huevos" });
    expect(foodPortion("arepa", 80)).toEqual({ kind: "units", count: 1, noun: "arepa" });
    expect(foodPortion("bread", 52)).toEqual({ kind: "units", count: 1.5, noun: "tajadas" });
  });

  it("usa gramos redondeados para el resto o para porciones mínimas", () => {
    expect(foodPortion("rice", 148)).toEqual({ kind: "grams", grams: 150 });
    expect(foodPortion("yog", 170)).toEqual({ kind: "grams", grams: 170 });
    expect(foodPortion("egg", 10)).toEqual({ kind: "grams", grams: 10 });
  });

  it("calcula kcal solo con alimentos del catálogo local", () => {
    expect(foodKcal("rice", 150)).toBe(195);
    expect(foodKcal("yog", 150)).toBeUndefined();
  });
});
