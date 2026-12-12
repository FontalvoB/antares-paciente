import { describe, expect, it } from "vitest";
import { buildExerciseWeek, inferGoal } from "../exercise/exercise-week";

describe("semana de Ejercicio", () => {
  it("infiere el objetivo cuyo patrón coincide con el tipo de hoy", () => {
    expect(inferGoal(40, "C")).toBe("bajar");
    expect(inferGoal(4, "H")).toBe("def");
    expect(inferGoal(4, "R", "def")).toBe("masa");
    expect(inferGoal(40, "Z")).toBeUndefined();
  });

  it("arma lunes a domingo con el patrón, hoy y los hechos", () => {
    // 2026-12-11 es viernes: día 40 del plan, patrón bajar CFCFCMC.
    const week = buildExerciseWeek({
      todayIso: "2026-12-11", todayPlanDay: 40, todayLetter: "C",
      doneDates: new Set(["2026-12-08"]),
    });
    expect(week.map((day) => day.iso)).toEqual([
      "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
    ]);
    expect(week.map((day) => day.letter).join("")).toBe("CFCFCMC");
    expect(week[4]).toMatchObject({ today: true, planDay: 40 });
    expect(week[1]).toMatchObject({ done: true, past: true });
  });

  it("sin patrón conocido solo muestra hoy; fuera del plan no hay tipo", () => {
    const week = buildExerciseWeek({ todayIso: "2026-12-11", todayPlanDay: 2, todayLetter: "Z", doneDates: new Set() });
    expect(week.filter((day) => day.letter).map((day) => day.iso)).toEqual(["2026-12-11"]);
    expect(week[0].planDay).toBeNull();
  });
});
