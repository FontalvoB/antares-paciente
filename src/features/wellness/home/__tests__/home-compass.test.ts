import { describe, expect, it } from "vitest";
import { homeCompassAction } from "../home-compass";
import type { HomeToday, MotorDayView } from "../home-today";

const date = "2026-12-11";
const complete = ["exercise", "diet", "vitals", "emotional", "chest"] as const;
const today: HomeToday = {
  status: "ready", date, day: 8, paused: false, steps: null,
  completedStepIds: ["exercise", "diet"], water: null, kcal: null, streak: null, closeDayOpen: true,
};
const motor: Extract<MotorDayView, { kind: "ready" }> = {
  kind: "ready", day: {
    today: 8, todayLocalDate: date, status: { state: "active" },
    logStatus: "open", streak: 1, real: true, personId: "person",
  },
};
const pick = (day: HomeToday = today, source: MotorDayView = motor, account: string | null = "account") =>
  homeCompassAction(day, source, account);

describe("Brújula de Inicio", () => {
  it("abre el primer paso pendiente con los destinos existentes y avanza con un estado confirmado", () => {
    expect(pick()).toMatchObject({
      tone: "next", label: "Signos vitales", screen: "wellness-vitals", progress: { done: 2, total: 5 },
    });
    expect(pick({ ...today, completedStepIds: ["exercise", "diet", "vitals"] })).toMatchObject({
      label: "Bienestar emocional", screen: "protocol", progress: { done: 3, total: 5 },
    });
    expect(pick({ ...today, completedStepIds: [] })).toMatchObject({ screen: "wellness-exercise" });
  });

  it("no presenta avance con datos ausentes, de otro día, no confirmados o sin sesión", () => {
    const states = [
      pick({ ...today, completedStepIds: undefined }),
      pick({ ...today, status: "unavailable" }),
      pick({ ...today, date: "2026-12-12" }),
      pick(today, { ...motor, stale: true }),
      pick(today, { ...motor, day: { ...motor.day, real: false } }),
      pick(today, { kind: "unlinked" }),
      pick(today, motor, null),
    ];
    for (const action of states) {
      expect(action).toMatchObject({ tone: "rest", screen: "wellness-plan" });
      expect(action.progress).toBeUndefined();
    }
  });

  it("mantiene acceso al programa para un plan pausado sin sugerir pasos ni cierre", () => {
    expect(pick({ ...today, paused: true, completedStepIds: complete })).toMatchObject({
      tone: "rest", eyebrow: "Plan en pausa", screen: "wellness-plan",
    });
  });

  it("distingue protocolo completo, revisión disponible y cierre confirmado", () => {
    const finished = { ...today, completedStepIds: complete };
    expect(pick(finished)).toMatchObject({ tone: "close", screen: "wellness-checkin" });
    expect(pick(finished, { ...motor, day: { ...motor.day, personId: undefined } })).toMatchObject({
      tone: "done", label: "Ver protocolo", screen: "protocol",
    });
    expect(pick(finished, { ...motor, day: { ...motor.day, logStatus: "missing" } })).toMatchObject({
      tone: "done", label: "Ver protocolo", screen: "protocol",
    });
    expect(pick(today, { ...motor, day: { ...motor.day, logStatus: "recorded" } })).toMatchObject({
      tone: "done", eyebrow: "Día cerrado", label: "Ver resumen", screen: "wellness-checkin",
    });
    expect(pick(today, { ...motor, day: { ...motor.day, logStatus: "recorded", personId: undefined } }))
      .toMatchObject({ tone: "rest", screen: "wellness-plan" });
  });
});
