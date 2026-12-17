import { describe, expect, it } from "vitest";
import { inWeightUnit, toWeightUnit } from "../weight-unit";

describe("unidad de peso de Salud", () => {
  it("convierte kilogramos a libras solo si se eligió lb", () => {
    expect(toWeightUnit(82.4, "kg")).toBe(82.4);
    expect(toWeightUnit(82.4, "lb")).toBeCloseTo(181.66, 2);
  });

  it("cambia «kg» por «lb» en el texto, sin tocar kg/m² ni palabras que lo contienen", () => {
    expect(inWeightUnit("62–66 kg", "lb")).toBe("62–66 lb");
    expect(inWeightUnit("Semana 2: 80 kg, -1 kg", "lb")).toBe("Semana 2: 80 lb, -1 lb");
    expect(inWeightUnit("27,2 kg/m²", "lb")).toBe("27,2 kg/m²");
    expect(inWeightUnit("hm2-wt-history-kgs", "lb")).toBe("hm2-wt-history-kgs");
    expect(inWeightUnit("62 kg", "kg")).toBe("62 kg");
  });
});
