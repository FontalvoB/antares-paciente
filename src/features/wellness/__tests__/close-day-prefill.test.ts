import { describe, expect, it } from "vitest";
import { prefillFromSteps } from "../checkin/close-day-form";

describe("AWA-247: cierre del día lleno desde los pasos", () => {
  it.each([
    [["exercise", "diet", "vitals", "emotional"], { adherence: "all", exercised: true }],
    [["exercise", "diet", "vitals"], { adherence: "most", exercised: true }],
    [["diet", "vitals"], { adherence: "most" }],
    [["exercise"], { adherence: "little", exercised: true }],
    // 1 de 4 sin ejercicio: «Poco» y el ejercicio en blanco.
    [["diet"], { adherence: "little" }],
    // Nada hecho: las dos preguntas en blanco.
    [[], {}],
  ] as const)("%j", (done, expected) => {
    expect(prefillFromSteps(done)).toEqual(expected);
  });

  it("nunca presupone «No» al ejercicio", () => {
    expect(prefillFromSteps(["diet"]).exercised).toBeUndefined();
    expect(prefillFromSteps([], false)).toEqual({});
    expect(prefillFromSteps(["diet", "vitals", "emotional"], false).exercised).toBeUndefined();
  });

  it("no resta el ejercicio cuando hoy no lo había", () => {
    expect(prefillFromSteps(["diet", "vitals", "emotional"], false))
      .toEqual({ adherence: "all" });
    expect(prefillFromSteps(["exercise", "diet", "vitals"], false).adherence).toBe("most");
  });

  it("el cofre no cuenta", () => {
    expect(prefillFromSteps(["chest"])).toEqual({});
  });
});
