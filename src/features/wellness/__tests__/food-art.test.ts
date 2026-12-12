import { describe, expect, it } from "vitest";
import { FOODS } from "../nutrition/meal-catalog";
import { foodArt, MACRO_FOOD } from "../nutrition/food-art";

describe("foodArt", () => {
  it("resuelve un ícono para cada alimento del catálogo y para los macros", () => {
    for (const code of [...Object.keys(FOODS), ...Object.values(MACRO_FOOD)]) {
      expect(foodArt(code), code).toBeTruthy();
    }
  });

  it("devuelve undefined si el código no existe, para usar la ilustración de respaldo", () => {
    expect(foodArt("no-existe")).toBeUndefined();
  });
});
