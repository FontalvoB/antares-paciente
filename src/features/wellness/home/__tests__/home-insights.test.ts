import { describe, expect, it } from "vitest";
import type { ProtocolRewardDay, ProtocolRewards } from "../../protocol/protocol-rewards-api";
import { homeInsights, recentActivity } from "../home-insights";
import type { HomeToday } from "../home-today";

const date = "2026-12-14";
const record = (localDate: string, steps: ProtocolRewardDay["steps"]) => ({ localDate, steps, bonus: 0, closed: false });
const snapshot: ProtocolRewards = {
  today: record(date, { exercise: 0, chest: 2 }),
  history: [record(date, { exercise: 10 }), record("2026-12-08", { diet: 10, vitals: 0 }),
    record("2026-12-07", { exercise: 10 }), record("2026-11-30", { emotional: 10 })],
  balance: 0, legacyBalance: 0, level: 1, levelName: "", streak: 0, longestStreak: 0,
};
const today: HomeToday = {
  status: "ready", date, day: 14, steps: { value: 2, goal: 5, nextStep: "diet" },
  completedStepIds: ["exercise", "chest"], paused: false, water: null, kcal: null, streak: null, closeDayOpen: true,
};
const point = (kg: number, date: string) => ({ date, kg, source: "clinical" as const });
const weight = { start: point(80, "2026-12-01"), latest: point(77, date), target: { lo: 68, hi: 72 } };
const translate = (key: string, params?: Record<string, string>) => key.replace("{n}", params?.n ?? "");

describe("Datos de avance junto al saludo", () => {
  it("compara dos semanas del plan sin duplicar hoy, sumar cofres ni descartar actividades de cero puntos", () => {
    expect(recentActivity(snapshot, date, "2026-12-01")).toEqual({ recent: 3, gain: 2 });
    expect(homeInsights(today, snapshot, "2026-12-01", weight, 25, String, translate).map(item => item.headline))
      .toEqual(["2 actividades más", "3 kg más cerca"]);
  });

  it("no anuncia mejoras con periodos parciales, otra fecha o sin registros previos", () => {
    expect(recentActivity(snapshot, date, "2026-12-04")).toEqual({ recent: 3, gain: 0 });
    expect(recentActivity(snapshot, "2026-12-13")).toBeNull();
    expect(recentActivity({ ...snapshot, history: [] }, date)).toEqual({ recent: 1, gain: 0 });
  });

  it("sin meta, con datos previos al plan o si el peso se aleja, no califica el cambio como mejora", () => {
    for (const input of [{ ...weight, target: null }, { ...weight, latest: point(81, date) },
      { ...weight, start: point(80, "2026-11-28") }]) {
      expect(homeInsights(today, undefined, "2026-12-01", input, null, String, translate)).toEqual([]);
    }
  });
});
