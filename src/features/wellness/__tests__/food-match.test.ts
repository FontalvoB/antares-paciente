import { describe, expect, it } from "vitest";
import { foodCodeByName } from "../nutrition/food-match";
import { foodArt } from "../nutrition/food-art";

describe("foodCodeByName (N16)", () => {
  it.each([
    ["Huevo entero", "egg"],
    ["Pan integral 100%", "bread"],
    ["Yogur griego natural sin azúcar", "yog"],
    ["Avena en hojuelas (seca)", "oats"],
    ["Semillas de chía", "chia"],
    ["Mantequilla de maní natural", "pb"],
    ["Tilapia a la plancha", "fish"],
    ["Lentejas cocidas", "lent"],
    ["Hummus", "chick"],
    ["Camote asado", "batata"],
    ["Papa cocida", "potato"],
    ["Papaya", "papaya"],
    ["Espinaca", "veg"],
    ["Brócoli al vapor", "brocc"],
    ["Queso cottage", "queso"],
  ])("%s → %s", (name, code) => {
    expect(foodCodeByName(name)).toBe(code);
    expect(foodArt(code)).toBeTruthy();
  });

  it("sin coincidencia devuelve undefined", () => {
    expect(foodCodeByName("Gelatina sin azúcar")).toBeUndefined();
  });
});
