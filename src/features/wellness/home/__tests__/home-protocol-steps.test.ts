import { describe, expect, it } from "vitest";
import { protocolStepsView } from "../home-protocol-steps";
import type { HomeToday } from "../home-today";

function today(overrides: Partial<HomeToday> = {}): HomeToday {
  return {
    status: "ready", date: "2026-12-10", day: 31, paused: false, steps: null,
    water: null, kcal: null, streak: 4, closeDayOpen: false, ...overrides,
  };
}

describe("protocolStepsView (AWA-214)", () => {
  it("marca hecho, siguiente y pendiente en el orden del protocolo", () => {
    const steps = protocolStepsView(today({ completedStepIds: ["exercise", "vitals"] }));
    expect(steps?.map(({ id, state }) => [id, state])).toEqual([
      ["exercise", "done"],
      ["diet", "next"],
      ["vitals", "done"],
      ["emotional", "todo"],
      ["chest", "todo"],
    ]);
  });

  it("apunta a pantallas ya publicadas", () => {
    const steps = protocolStepsView(today({ completedStepIds: [] }));
    expect(Object.fromEntries(steps!.map(({ id, screen }) => [id, screen]))).toEqual({
      exercise: "wellness-exercise",
      diet: "wellness-diet",
      vitals: "wellness-vitals",
      emotional: "protocol",
      chest: "protocol",
    });
  });

  it("con todo hecho no deja ningún paso como siguiente", () => {
    const steps = protocolStepsView(today({ completedStepIds: ["exercise", "diet", "vitals", "emotional", "chest"] }));
    expect(steps?.every((step) => step.state === "done")).toBe(true);
  });

  it("devuelve null sin pasos confirmados, sin plan listo o en pausa", () => {
    expect(protocolStepsView(today())).toBeNull();
    expect(protocolStepsView(today({ status: "loading", completedStepIds: [] }))).toBeNull();
    expect(protocolStepsView(today({ status: "none", completedStepIds: [] }))).toBeNull();
    expect(protocolStepsView(today({ status: "unavailable", completedStepIds: [] }))).toBeNull();
    expect(protocolStepsView(today({ paused: true, completedStepIds: ["exercise"] }))).toBeNull();
  });
});
