import { beforeEach, describe, expect, it } from "vitest";
import { closeDayPrefill, exerciseCheckinKey, readExerciseCheckin } from "../exercise/exercise-checkin";

beforeEach(() => localStorage.clear());

describe("chequeo de Ejercicio → cierre del día", () => {
  it("lee el chequeo de la cuenta, fecha y día del plan", () => {
    localStorage.setItem(exerciseCheckinKey("acc"), JSON.stringify({ date: "2026-12-11", day: 40, pain: 5, fatigue: true, dizziness: false }));
    expect(readExerciseCheckin("acc", "2026-12-11", 40)).toEqual({ pain: 5, fatigue: true, dizziness: false });
    expect(readExerciseCheckin("acc", "2026-12-12", 41)).toBeNull();
    expect(readExerciseCheckin("otra", "2026-12-11", 40)).toBeNull();
  });

  it("prellena dolor y síntomas solo si contó algo", () => {
    expect(closeDayPrefill({ pain: 0, fatigue: false, dizziness: false })).toBeNull();
    expect(closeDayPrefill({ pain: 8, fatigue: true, dizziness: true })).toEqual({ pain: 8, symptoms: ["mareo", "fatiga"] });
  });
});
