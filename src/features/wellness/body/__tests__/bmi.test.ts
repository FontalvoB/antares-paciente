import { describe, expect, it } from "vitest";
import { ADULT_AGE, ageOn, bmiValue, whoBmiCategory, WHO_BMI_CATEGORIES } from "../bmi";

// Con 1 m de estatura el IMC es el peso: los límites se prueban sin aritmética.
const category = (weight: number, age: number | null = 40) => whoBmiCategory(bmiValue(weight, 1), age);

describe("IMC de Salud (AWA-217)", () => {
  it("son las seis categorías de la OMS, contiguas y sin huecos", () => {
    expect(WHO_BMI_CATEGORIES.map(({ id }) => id)).toEqual(["under", "normal", "over", "obesity1", "obesity2", "obesity3"]);
    for (let i = 1; i < WHO_BMI_CATEGORIES.length; i++) expect(WHO_BMI_CATEGORIES[i].min).toBe(WHO_BMI_CATEGORIES[i - 1].max);
  });

  it.each([
    [18.4, "under"], [18.5, "normal"], [24.9, "normal"], [25, "over"], [29.9, "over"], [30, "obesity1"],
    [34.9, "obesity1"], [35, "obesity2"], [39.9, "obesity2"], [40, "obesity3"], [62, "obesity3"],
  ] as const)("IMC %s es %s", (bmi, id) => expect(category(bmi)).toBe(id));

  it("clasifica el IMC ya redondeado a un decimal, el mismo que se ve", () => {
    // 18,49 se muestra 18,5 y 24,96 se muestra 25,0: la categoría sigue al número visible.
    expect(bmiValue(18.49, 1)).toBe(18.5);
    expect(category(18.49)).toBe("normal");
    expect(bmiValue(24.96, 1)).toBe(25);
    expect(category(24.96)).toBe("over");
    expect(bmiValue(83, 1.74)).toBe(27.4);
  });

  it("sin categoría para menores de 18; edad desconocida cuenta como adulto", () => {
    expect(category(27, 17)).toBeNull();
    expect(category(27, ADULT_AGE)).toBe("over");
    expect(category(27, null)).toBe("over");
  });

  it("sin estatura (o sin peso) no hay IMC ni categoría: nunca se estima", () => {
    expect(bmiValue(80, null)).toBeNull();
    expect(bmiValue(80, undefined)).toBeNull();
    expect(bmiValue(null, 1.7)).toBeNull();
    expect(bmiValue(80, 0)).toBeNull();
    expect(whoBmiCategory(null)).toBeNull();
    expect(whoBmiCategory(Number.NaN)).toBeNull();
  });

  it("ageOn cuenta años cumplidos y descarta fechas inválidas", () => {
    expect(ageOn("2008-12-17", "2026-12-17")).toBe(18);
    expect(ageOn("2008-12-18", "2026-12-17")).toBe(17);
    expect(ageOn("2008-11-30T00:00:00", "2026-12-17")).toBe(18);
    expect(ageOn("2030-01-01", "2026-12-17")).toBeNull();
    expect(ageOn("", "2026-12-17")).toBeNull();
    expect(ageOn(null, "2026-12-17")).toBeNull();
    expect(ageOn("17/12/2008", "2026-12-17")).toBeNull();
  });
});
