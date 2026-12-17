import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MetricsHistoryDto } from "../../../../services/program/types";
import { motorCheckinOwner, saveCheckin } from "../../checkin/checkin-store";
import type { DailyCheckin } from "../../checkin/close-day";
import type { MotorDayView } from "../home-today";
import { buildHomeBodyWeight, useHomeBodyWeight } from "../useHomeBodyWeight";

vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ user: { id: "test-user" } }) }));
vi.mock("../../../../hooks/useMyMetricsHistory", () => ({ useMyMetricsHistory: () => ({ history: undefined, isLoading: false }) }));

const day = (status: "open" | "recorded" = "open", paused = false): MotorDayView => ({
  kind: "ready",
  day: {
    today: 10, todayLocalDate: "2026-12-11", personId: "test-person",
    status: { state: paused ? "paused" : "active" }, logStatus: status, streak: 0,
    sync: { personId: "test-person", events: [], logs: [{ day: 7, date: "2026-12-08", adherence: 0, weightKg: 83, waistCm: null, completedExercise: false }] },
  },
});

const clinical = (heightCm: number | null, points: { date: string; value: number }[]): MetricsHistoryDto => ({
  heightCm, metrics: [{ code: "weight", unit: "kg", target: null, favorableDirection: null, points }],
});
const log = (weightKg: number): DailyCheckin => ({ weightKg, sleepHours: 8, energy: 4, pain: 0, symptoms: [], adherence: 100, waistCm: null, exercised: false });

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("useHomeBodyWeight", () => {
  it("muestra el objetivo remoto sin caché ni historial y conserva el inicio tras el primer cierre", () => {
    const motor = day();
    if (motor.kind !== "ready") throw new Error("Se esperaba un plan");
    const remote = { ...motor.day, real: true, startDate: "2026-12-02", sync: undefined,
      objective: { goal: "bajar" as const, initialWeightKg: 80, targetWeightKg: 70 } };
    const initialProps: { view: MotorDayView; account: string | null } = {
      view: { ...motor, day: remote }, account: "account",
    };
    const { result, rerender } = renderHook(({ view, account }) => useHomeBodyWeight(view, account), { initialProps });
    expect(result.current.latest).toEqual({ date: "2026-12-02", kg: 80, source: "plan" });
    expect(result.current.target).toEqual({ lo: 70, hi: 70 });
    rerender({ view: { ...motor, day: { ...remote, logStatus: "recorded", measuredWeightKg: 77 } }, account: "account" });
    expect(result.current.latest).toEqual({ date: "2026-12-11", kg: 77, source: "close-day" });
    expect(result.current.start?.kg).toBe(80);
    rerender({ view: { ...motor, day: remote, stale: true }, account: "account" });
    expect(result.current.latest).toBeNull();
    rerender({ view: { ...motor, day: remote }, account: null });
    expect(result.current.target).toBeNull();
    expect(result.current.latest).toBeNull();
  });

  it("conserva los cierres cuando la respuesta de historial omite las métricas", () => {
    const result = buildHomeBodyWeight(day(), {} as MetricsHistoryDto, {}, true);
    expect(result.latest).toEqual({ date: "2026-12-08", kg: 83, source: "close-day" });
    expect(result.bmi).toBeNull();
  });

  it("calcula el IMC con la talla del cuestionario cuando el historial clínico no trae una", () => {
    const history = (heightCm: number | null) => ({ heightCm, metrics: [] }) as unknown as MetricsHistoryDto;
    const noHeight = buildHomeBodyWeight(day(), history(null), {}, true, false, false, undefined, 170);
    expect(noHeight.heightM).toBe(1.7);
    expect(noHeight.bmi).toBeCloseTo(83 / 1.7 ** 2, 5);
    // La talla clínica manda sobre la del cuestionario.
    expect(buildHomeBodyWeight(day(), history(180), {}, true, false, false, undefined, 170).heightM).toBe(1.8);
    expect(buildHomeBodyWeight(day(), history(null), {}, true).bmi).toBeNull();
  });

  it("lee el rango objetivo de la serie y descarta uno incoherente", () => {
    const withTarget = (target: { lo: number | null; hi: number | null } | null) => buildHomeBodyWeight(day(), {
      heightCm: 170, metrics: [{ code: "weight", unit: "kg", target, favorableDirection: "down", points: [] }],
    }, {}, true);
    expect(withTarget({ lo: 62, hi: 66 }).target).toEqual({ lo: 62, hi: 66 });
    expect(withTarget({ lo: null, hi: 70 }).target).toEqual({ lo: null, hi: 70 });
    expect(withTarget({ lo: 70, hi: 60 }).target).toBeNull();
    expect(withTarget({ lo: 0, hi: null }).target).toBeNull();
    expect(withTarget(null).target).toBeNull();
  });

  it("marca la falla de carga solo cuando ya no está cargando", () => {
    expect(buildHomeBodyWeight(day(), undefined, {}, true, false, true).loadFailed).toBe(true);
    expect(buildHomeBodyWeight(day(), undefined, {}, true, true, true).loadFailed).toBe(false);
  });

  it("une tres fuentes por fecha, prefiere el dato del equipo y compara con la fecha anterior", () => {
    // Regla común con Progreso (AWA-217): en la misma fecha, equipo > dispositivo > cierre del día.
    const weight = buildHomeBodyWeight(day(), clinical(174, [
      { date: "2026-12-06", value: 81 }, { date: "2026-12-08", value: 82 }, { date: "2026-12-07", value: 84 },
    ]), { "2026-12-07": log(82.4), "2026-12-08": log(85) }, true);
    expect(weight.latest).toEqual({ date: "2026-12-08", kg: 82, source: "clinical" });
    expect(weight.previous).toEqual({ date: "2026-12-07", kg: 84, source: "clinical" });
    expect(weight.latest!.kg - weight.previous!.kg).toBeCloseTo(-2);
    expect(weight.trend.map(({ kg }) => kg)).toEqual([81, 84, 82]);
    expect(weight.bmi).toBeCloseTo(27.1, 1);
  });

  it("sin dato del equipo en esa fecha, el cierre del día sí cuenta", () => {
    const weight = buildHomeBodyWeight(day(), clinical(174, [{ date: "2026-12-06", value: 81 }]),
      { "2026-12-07": log(82.4) }, true);
    expect(weight.trend.map(({ date, source }) => [date, source])).toEqual([
      ["2026-12-06", "clinical"], ["2026-12-07", "close-day"], ["2026-12-08", "close-day"],
    ]);
  });

  it.each([[18.49, "under"], [18.5, "reference"], [24.99, "reference"], [25, "over"], [29.99, "over"], [30, "obesity"]])(
    "clasifica IMC %s como %s", (weight, category) => {
      const result = buildHomeBodyWeight({ kind: "legacy" }, clinical(100, [{ date: "2026-12-11", value: weight }]), {}, true);
      expect(result.category).toBe(category);
    },
  );

  it("limita la tendencia a ocho fechas y no inventa IMC si falta la talla", () => {
    const result = buildHomeBodyWeight({ kind: "legacy" }, clinical(null, Array.from({ length: 10 }, (_, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, "0")}`, value: 83 + index,
    }))), {}, true);
    expect(result.trend).toHaveLength(8);
    expect(result.trend[0].kg).toBe(85);
    expect(result.start?.kg).toBe(83);
    expect(result.bmi).toBeNull();
  });

  it("no permite un segundo peso cuando el Motor ya registró el cierre, ni en pausa", () => {
    const { result, rerender } = renderHook(({ motor }) => useHomeBodyWeight(motor, "account"), { initialProps: { motor: day() } });
    expect(result.current.canRecordToday).toBe(true);
    rerender({ motor: day("recorded") });
    expect(result.current.canRecordToday).toBe(false);
    rerender({ motor: day("open", true) });
    expect(result.current.canRecordToday).toBe(false);
  });

  it("lee el cierre real pendiente de esta cuenta y bloquea el segundo registro", async () => {
    await saveCheckin(motorCheckinOwner("account", "test-person"), "2026-12-11", log(80), new Date(), 10, "test-person");
    const { result } = renderHook(() => useHomeBodyWeight(day(), "account"));
    expect(result.current.latest).toEqual({ date: "2026-12-11", kg: 80, source: "close-day" });
    expect(result.current.canRecordToday).toBe(false);
  });
});

it("no compara el avance con un registro clínico anterior al plan", () => {
  const motor = day();
  if (motor.kind !== "ready") throw new Error("Se esperaba un plan");
  motor.day.startDate = "2026-12-02";
  const weight = buildHomeBodyWeight(motor, clinical(174, [
    { date: "2026-09-01", value: 91 }, { date: "2026-12-05", value: 84 },
  ]), {}, true);
  expect(weight.start?.kg).toBe(84);
  expect(weight.latest?.kg).toBe(83);
  expect(weight.trend).toHaveLength(3);
});
