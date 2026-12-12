import { describe, expect, it } from "vitest";
import { stepResults } from "../protocol-results";

const t = (key: string, params: Record<string, string> = {}) =>
  key.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? "");
const today = "2026-12-11";
const reading = (value: number) => ({
  date: today, value, source: "apple", measuredAt: `${today}T08:00:00Z`, timezoneOffset: -300, previous: [],
});

describe("stepResults", () => {
  it("muestra lo que se hizo en cada paso", () => {
    const results = stepResults({
      t, lang: "es", today, meals: 3,
      exercise: { minutes: 16, items: [{}, {}, {}, {}] } as never,
      vitals: { steps: { [today]: reading(7420) } },
    });
    expect(results).toEqual({
      exercise: "16 min · 4 ejercicios",
      diet: "3 de 4 comidas",
      vitals: "7.420 pasos",
    });
  });

  it("cuenta las medidas de hoy si no hay pasos y no inventa datos", () => {
    expect(stepResults({ t, lang: "es", today, vitals: { heartRate: { [today]: reading(70) } } }))
      .toEqual({ vitals: "1 medida hoy" });
    expect(stepResults({ t, lang: "es", today, meals: 0, vitals: { heartRate: { "2026-12-10": reading(70) } } }))
      .toEqual({});
  });
});
