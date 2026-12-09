import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import * as program from "../../../../services/program/program-service";
import type { NutritionIntakeLogDto, ProgramSnapshotDto, TodayTaskDto } from "../../../../services/program/types";
import { addWaterServing } from "../../nutrition/diet-store";
import { getWellnessHomeData, savePlanSnapshot, toggleProtocolStep } from "../../state/wellness-home-store";
import { buildHomeToday, type HomeTodayInput } from "../home-today";
import { homeNutritionIntake, useHomeNutritionIntake } from "../useHomeNutritionIntake";

const date = "2026-12-09";
const previous = "2026-12-08";
const now = new Date(2026, 11, 8, 23, 50);
const food: NutritionIntakeLogDto = {
  mealCode: "alm", calories: 420, source: "manual", localDate: date, createdAt: "2026-12-09T12:10:00Z",
};
const drink: NutritionIntakeLogDto = { ...food, mealCode: "agua", calories: 15, waterMl: 325 };
const targets = { waterMl: 2300, kcal: 1800, proteinG: 100, carbsG: 150, fatG: 40, fiberG: 20 };
function snapshot(logs?: NutritionIntakeLogDto[] | null, todayLocalDate = date) {
  const task: TodayTaskDto = {
    taskCode: "nut", title: "", short: "", points: 0, status: "Pending", completedAt: null,
    content: { nutritionIntakeLogs: logs },
  };
  return { todayTasks: [task], todayLocalDate };
}
function input(): HomeTodayInput {
  return {
    motor: { kind: "ready", day: { today: 4, todayLocalDate: date, status: { state: "active" },
      streak: 1, logStatus: "open", nutrition: targets } },
    local: getWellnessHomeData("Prueba", now), now,
    account: "a", rewards: { account: "a", unavailable: false }, intake: null,
  };
}
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it("combines only the authenticated intake and Motor goals for the plan's local date", () => {
  addWaterServing(now); // A pre-existing device-global log on the device's different date.
  const intake = homeNutritionIntake(snapshot([food, { ...food, localDate: previous }, drink]), "a", date);
  const today = buildHomeToday({ ...input(), intake });
  expect(today.date).toBe(date);
  expect(today.kcal).toEqual({ value: 420, goal: 1800 });
  expect(today.water).toEqual({ value: 325, goal: 2300 });
  for (const foreign of [{ ...intake!, account: "b" }, { ...intake!, date: previous }, null]) {
    const result = buildHomeToday({ ...input(), intake: foreign });
    expect(result.water).toEqual({ value: null, goal: 2300 });
    expect(result.kcal).toEqual({ value: null, goal: 1800 });
  }
});

it("distinguishes zero from missing intake, unavailable tasks, and mismatched dates", () => {
  const read = (logs?: NutritionIntakeLogDto[] | null) => homeNutritionIntake(snapshot(logs), "a", date);
  expect(read([])).toMatchObject({ kcal: 0, waterMl: 0 });
  expect(read([{ ...food, calories: 0 }, { ...drink, waterMl: 0 }])).toMatchObject({ kcal: 0, waterMl: 0 });
  expect(read([{ ...food, calories: null }, drink])).toMatchObject({ kcal: null, waterMl: 325 });
  expect(read([{ ...drink, waterMl: null }])).toMatchObject({ kcal: 0, waterMl: null });
  expect(read(null)).toBeNull();
  expect(read()).toBeNull();
  expect(read([{ ...drink, localDate: previous }])).toBeNull();
  expect(homeNutritionIntake(snapshot([], previous), "a", date)).toBeNull();
  expect(homeNutritionIntake({ todayLocalDate: date, todayTasks: [] }, "a", date)).toBeNull();
});

it("retains device-only diet for a local plan and never consults it for a signed-in session", () => {
  savePlanSnapshot({ name: "Prueba", startDate: previous, createdAt: now.toISOString(),
    goal: "bajar", totalDays: 365, ...targets });
  addWaterServing(now);
  toggleProtocolStep("diet", true, now);
  const local = { ...input(), account: null, motor: { kind: "legacy" as const } };
  expect(buildHomeToday(local)).toMatchObject({ water: { value: 250 }, adherencePct: 3, level: 1 });
  expect(buildHomeToday({ ...local, account: "b" }).status).toBe("loading");
});

it("uses seven days of owned reward steps for Vita, anchored to the Motor date", () => {
  const today = { localDate: date, steps: { diet: 0 }, bonus: 0, closed: false };
  const rewards: HomeTodayInput["rewards"] = {
    account: "a", unavailable: false, snapshot: {
      today,
      history: [today, { ...today, localDate: "2026-12-03", steps: { exercise: 2, vitals: 1 } },
        { ...today, localDate: "2026-12-02" }],
      balance: 500, legacyBalance: 490, level: 3, levelName: "", streak: 0, longestStreak: 0,
    },
  };
  expect(buildHomeToday({ ...input(), rewards })).toMatchObject({
    steps: { value: 1 }, adherencePct: 9, level: 3, streak: 1,
  });
  const empty = { ...rewards.snapshot!, history: [], today: { ...today, steps: {} } };
  expect(buildHomeToday({ ...input(), rewards: { ...rewards, snapshot: empty } }).adherencePct).toBe(0);
  const wrongDay = { ...rewards.snapshot!, today: { ...rewards.snapshot!.today, localDate: previous } };
  for (const unconfirmed of [
    { ...rewards, account: "b" }, { ...rewards, snapshot: wrongDay },
    { ...rewards, unavailable: true }, { ...rewards, snapshot: undefined },
  ]) {
    const result = buildHomeToday({ ...input(), rewards: unconfirmed });
    expect(result.steps).toBeNull();
    expect(result.adherencePct).toBeUndefined();
    expect(result.level).toBeUndefined();
    expect(result.streak).toBe(1);
  }
});

it("drops previous intake immediately on a patient or Motor day change, even while a reply is pending", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const resolved = snapshot([food, drink]) as ProgramSnapshotDto;
  let replyB!: (value: ProgramSnapshotDto) => void;
  const load = vi.spyOn(program, "readProgramSnapshot").mockResolvedValueOnce(resolved)
    .mockImplementationOnce(() => new Promise(resolve => { replyB = resolve; }))
    .mockResolvedValue(resolved);
  const { result, rerender, unmount } = renderHook(
    ({ account, day }: { account: string | null; day: string }) => useHomeNutritionIntake(account, day),
    {
      initialProps: { account: "a" as string | null, day: date },
      wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children),
    },
  );
  await waitFor(() => expect(result.current?.waterMl).toBe(325));
  expect(load).toHaveBeenCalledWith({ expectedUserId: "a", signal: expect.any(AbortSignal) });
  rerender({ account: "b", day: date });
  expect(result.current).toBeNull();
  await waitFor(() => expect(load).toHaveBeenCalledWith({ expectedUserId: "b", signal: expect.any(AbortSignal) }));
  rerender({ account: "b", day: previous });
  replyB(resolved);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
  expect(result.current).toBeNull();
  rerender({ account: null, day: date });
  expect(result.current).toBeNull();
  unmount();
  client.clear();
});
