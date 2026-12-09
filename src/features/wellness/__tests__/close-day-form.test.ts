import { describe, expect, it } from "vitest";
import {
  ADHERENCE_LEVELS,
  FIELD_ORDER,
  isValidSleep,
  sleepParts,
  toggleSymptom,
  validateCloseDay,
} from "../checkin/close-day-form";
import type {
  CloseDayDraft,
  CloseDayMeasures,
} from "../checkin/close-day-form";
import type { DailyCheckin } from "../checkin/close-day";

const NO_MEASURES: CloseDayMeasures = {
  weightKg: null,
  waistCm: null,
  invalid: {},
};
const COMPLETE: CloseDayDraft = {
  sleepHours: 7.25,
  energy: 4,
  pain: 2,
  adherence: "most",
  exercised: true,
  symptoms: [],
  none: false,
};

describe("AWA-199 · reglas del cierre visual", () => {
  it("mapea Todo/Casi/Poco exactamente a 100/70/30", () => {
    expect(ADHERENCE_LEVELS).toEqual({ all: 100, most: 70, little: 30 });
    for (const [level, value] of [
      ["all", 100],
      ["most", 70],
      ["little", 30],
    ] as const) {
      const result = validateCloseDay(
        { ...COMPLETE, adherence: level },
        NO_MEASURES,
      );
      expect(result.ok && result.input.adherence).toBe(value);
    }
  });

  it("construye el payload vigente con las mismas claves y tipos", () => {
    const result = validateCloseDay(
      { ...COMPLETE, symptoms: ["fatiga", "mareo"] },
      { weightKg: 72.5, waistCm: 81, invalid: {} },
    );
    expect(result).toEqual({
      ok: true,
      input: {
        adherence: 70,
        sleepHours: 7.25,
        energy: 4,
        pain: 2,
        symptoms: ["fatiga", "mareo"],
        weightKg: 72.5,
        waistCm: 81,
        exercised: true,
      } satisfies DailyCheckin,
    });
    if (result.ok)
      expect(Object.keys(result.input).sort()).toEqual([
        "adherence",
        "energy",
        "exercised",
        "pain",
        "sleepHours",
        "symptoms",
        "waistCm",
        "weightKg",
      ]);
  });

  it("acepta sueño de 4 a 10 h en pasos de 15 min y rechaza el resto", () => {
    expect([4, 4.25, 7.5, 9.75, 10].every(isValidSleep)).toBe(true);
    expect([3.75, 10.25, 7.1, Number.NaN, undefined].some(isValidSleep)).toBe(
      false,
    );
    expect(sleepParts(7.25)).toEqual({ hours: 7, minutes: 15 });
    expect(sleepParts(10)).toEqual({ hours: 10, minutes: 0 });
  });

  it("Ninguno es excluyente y equivale a una lista vacía", () => {
    let selection = toggleSymptom({ symptoms: [], none: false }, "hambre");
    selection = toggleSymptom(selection, "mareo");
    expect(selection).toEqual({ symptoms: ["mareo", "hambre"], none: false });
    selection = toggleSymptom(selection, "none");
    expect(selection).toEqual({ symptoms: [], none: true });
    selection = toggleSymptom(selection, "fatiga");
    expect(selection).toEqual({ symptoms: ["fatiga"], none: false });
    const result = validateCloseDay(
      { ...COMPLETE, ...toggleSymptom(selection, "none") },
      NO_MEASURES,
    );
    expect(result.ok && result.input.symptoms).toEqual([]);
  });

  it("devuelve los pendientes en orden visual y no construye payload", () => {
    const result = validateCloseDay(
      { symptoms: [], none: false, energy: 6, pain: 1.5 },
      { weightKg: null, waistCm: null, invalid: { waistCm: true } },
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        "sleepHours",
        "energy",
        "pain",
        "adherence",
        "exercised",
        "waistCm",
      ],
    });
    expect(FIELD_ORDER[0]).toBe("sleepHours");
  });
});
