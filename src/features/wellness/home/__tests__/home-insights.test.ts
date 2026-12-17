import { describe, expect, it } from "vitest";
import type { ProtocolRewardDay, ProtocolRewards } from "../../protocol/protocol-rewards-api";
import { activityChange, homeInsights, homeTodayInsights } from "../home-insights";
import type { HomeToday, MotorDayView } from "../home-today";

const date = "2026-12-15";
const startDate = "2026-12-01";
const record = (localDate: string, steps: ProtocolRewardDay["steps"]) => ({ localDate, steps, bonus: 0, closed: false });
const snapshot: ProtocolRewards = {
  today: record(date, {}),
  history: [record(date, { exercise: 10 }), record("2026-12-14", { exercise: 0, chest: 10 }),
    record("2026-12-08", { diet: 10, vitals: 0 }), record("2026-12-07", { exercise: 10 }),
    record("2026-11-30", { emotional: 10 })],
  balance: 50, legacyBalance: 0, level: 1, levelName: "", streak: 0, longestStreak: 0,
};
const today: HomeToday = {
  status: "ready", date, day: 15, steps: { value: 0, goal: 5, nextStep: "exercise" },
  completedStepIds: [], paused: false, water: null, kcal: null, streak: null, closeDayOpen: true,
};
const motor: MotorDayView = { kind: "ready", day: { startDate, today: 15, todayLocalDate: date, real: true,
  status: { state: "active" }, logStatus: "open", streak: 0 } };
const point = (kg: number, date: string) => ({ date, kg, source: "clinical" as const });
const weight = { start: point(80, startDate), latest: point(77, date), target: { lo: 68, hi: 72 } };
const translate = (key: string, params?: Record<string, string>) =>
  key.replace(/\{(\w+)\}/g, (_, key) => params?.[key] ?? "");

describe("Cambios junto al saludo", () => {
  it("compara dos semanas cerradas sin contar hoy, el cofre ni fechas fuera del intervalo", () => {
    expect(activityChange(snapshot, date, startDate)).toBe(2);
    expect(homeInsights(today, snapshot, motor, weight, String, translate))
      .toEqual([{ headline: "2 actividades más", detail: "en 7 días" }, { headline: "3 kg más cerca", detail: "de tu meta" }]);
  });

  it("muestra un descenso con su cifra y su periodo, sin frases de más", () => {
    const less = { ...snapshot, history: [record("2026-12-07", { diet: 0, exercise: 0 }), record("2026-12-14", { diet: 0 })] };
    expect(homeInsights(today, less, motor, weight, String, translate)[0])
      .toEqual({ headline: "1 actividad menos", detail: "en 7 días" });
  });

  it("sin dos periodos comparables no sustituye el avance con una tarea o un total", () => {
    expect(activityChange(snapshot, date, "2026-12-04")).toBeNull();
    expect(activityChange(snapshot, "2026-12-13", startDate)).toBeNull();
    const partial = { ...snapshot, history: [record("2026-12-14", { diet: 0 })] };
    expect(homeInsights(today, partial, motor, { ...weight, latest: weight.start }, String, translate)).toEqual([]);
    expect(homeInsights(today, undefined, motor, { ...weight, start: point(81, "2026-11-28") }, String, translate)).toEqual([]);
  });

  it("muestra la variación del peso sin calificar una subida o una bajada como favorable por sí sola", () => {
    expect(homeInsights(today, undefined, motor, { ...weight, target: null }, String, translate)[0].headline).toBe("3 kg menos");
    expect(homeInsights(today, undefined, motor, { ...weight, latest: point(81, date) }, String, translate)[0].headline).toBe("1 kg más");
  });

  it("compara la adherencia de los últimos dos cierres", () => {
    const logs = [0.4, 0.7].map((adherence, i) => ({
      day: i + 1, date: "2026-12-0" + (i + 1), adherence, waistCm: null, weightKg: null, completedExercise: true,
    }));
    const withLogs: MotorDayView = { kind: "ready", day: { ...motor.day, sync: { events: [], personId: "qa", logs } } };
    expect(homeInsights(today, undefined, withLogs, weight, String, translate).at(-1)?.headline).toBe("Del 40% al 70%");
  });
});

describe("Datos de hoy cuando no hay avance", () => {
  const base = { status: "ready", date: "2026-12-14", day: 3, paused: false, water: null, kcal: null, streak: null, closeDayOpen: false } as const;
  const tr = (key: string, params: Record<string, string> = {}) => key.replace(/\{(\w+)\}/g, (_, k) => params[k]);
  it("muestra lo que queda del día, la distancia a la meta y el día del plan", () => {
    const today = { ...base, steps: { value: 0, goal: 5, nextStep: null } };
    const latest = { kg: 75, date: "2026-12-01", source: "plan" as const };
    expect(homeTodayInsights(today, { latest, target: { lo: 70, hi: 70 } }, 365, String, tr).map(i => `${i.headline} ${i.detail}`))
      .toEqual(["5 actividades para hoy", "5 kg para tu meta", "Día 3 de 365 de tu plan"]);
  });
  it("nunca queda vacío", () => {
    expect(homeTodayInsights({ ...base, day: null, steps: null }, { latest: null, target: null }, 365, String, tr))
      .toEqual([{ headline: "Tu progreso", detail: "al registrar tu día" }]);
  });
});
