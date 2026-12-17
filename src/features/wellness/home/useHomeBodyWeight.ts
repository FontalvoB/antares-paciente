import { useEffect, useState } from "react";
import { useApp } from "../../../context/AppContext";
import { useMyMetricsHistory } from "../../../hooks/useMyMetricsHistory";
import type { MeasurementItemDto } from "../../../services/measurements/types";
import type { MetricsHistoryDto } from "../../../services/program/types";
import { computeBmi } from "../../../utils/body-composition";
import { checkinHistory, closeDayScope, loadCheckins, subscribeCheckins } from "../checkin/checkin-store";
import type { DailyCheckin } from "../checkin/close-day";
import { loadPlanSnapshot } from "../state/wellness-home-store";
import {
  closeDayReadings, historyReadings, measurementReadings, resolveByDate, type BodyOrigin, type BodyReading,
} from "../body/body-precedence";
import { patientObjective, verifiedPlanGoal } from "./home-plan-goal";
import type { MotorDayView } from "./home-today";

export type WeightPoint = { date: string; kg: number; source: "close-day" | "clinical" | "plan" };
/** Rango objetivo de la serie clínica de peso (`target` del contrato), si el equipo lo definió. */
export type WeightTarget = { lo: number | null; hi: number | null };

/** Serie clínica que comparten Inicio, Salud y Progreso (misma clave de caché). */
export const BODY_HISTORY_CODES = ["weight", "waist"] as const;

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

export function buildHomeBodyWeight(
  motor: MotorDayView, history: MetricsHistoryDto | undefined,
  local: Record<string, DailyCheckin>, canRecordToday: boolean, loading = false, loadFailed = false,
  initial?: WeightPoint, planHeightCm?: number | null, measurements?: readonly MeasurementItemDto[],
) {
  // Una sola regla para el peso (AWA-217): la misma de Progreso, en `resolveByDate`.
  const readings: BodyReading[] = [];
  if (initial) readings.push({ date: initial.date, value: initial.kg, origin: "plan" });
  const metrics = Array.isArray(history?.metrics) ? history.metrics : [];
  const series = metrics.find(({ code }) => code.toLowerCase() === "weight");
  readings.push(...historyReadings(history, "weight"), ...measurementReadings(measurements, "weight"));
  const lo = positive(series?.target?.lo) ? series.target.lo : null;
  const hi = positive(series?.target?.hi) ? series.target.hi : null;
  const target: WeightTarget | null = lo === null && hi === null || lo !== null && hi !== null && lo > hi ? null : { lo, hi };
  readings.push(...closeDayReadings(Object.entries(local).map(([date, input]) => ({ date, weightKg: input.weightKg })), "weightKg"));
  if (motor.kind === "ready") {
    if (motor.day.logStatus === "recorded") {
      readings.push(...closeDayReadings([{ date: motor.day.todayLocalDate, weightKg: motor.day.measuredWeightKg }], "weightKg"));
    }
    // Ante un cierre ya confirmado por el Motor se prefiere ese dato al caché local (llega después).
    readings.push(...closeDayReadings(motor.day.sync?.logs, "weightKg"));
  }
  const source = (origin: BodyOrigin): WeightPoint["source"] =>
    origin === "plan" ? "plan" : origin === "close-day" || origin === "patient" ? "close-day" : "clinical";
  const byDate = resolveByDate(readings).map(({ date, value, origin }): WeightPoint => ({ date, kg: value, source: source(origin) }));
  const seriesByDate = byDate;
  const trend = seriesByDate.slice(-8);
  const from = motor.kind === "ready" ? motor.day.startDate : undefined;
  const start = initial ?? seriesByDate.find(point => !from || point.date >= from) ?? null;
  const latest = trend.at(-1) ?? null;
  const previous = trend.at(-2) ?? null;
  // La talla clínica manda; si aún no hay, la del cuestionario inicial (la que la persona escribió al crear su plan).
  const heightCm = positive(history?.heightCm) ? history.heightCm : planHeightCm;
  const heightM = typeof heightCm === "number" && Number.isFinite(heightCm) && heightCm > 0 ? heightCm / 100 : null;
  const bmi = computeBmi(latest?.kg, heightM);
  const category: "under" | "reference" | "over" | "obesity" | null = bmi === null ? null : bmi < 18.5 ? "under" : bmi < 25 ? "reference" : bmi < 30 ? "over" : "obesity";
  return {
    status: loading ? "loading" as const : "ready" as const,
    start, latest, previous, trend, heightM, bmi, category, canRecordToday, target,
    /** El historial clínico no cargó (no incluye 404 «sin inscripción», que es vacío honesto). */
    loadFailed: !loading && loadFailed,
  };
}

/** `measurements`: filas de `/me/measurements` que la vista ya leyó (Salud); Inicio no las pide. */
export function useHomeBodyWeight(motor: MotorDayView, account: string | null, measurements?: readonly MeasurementItemDto[]) {
  const { user } = useApp();
  const { scope, key } = closeDayScope(motor, user, undefined, account);
  const { history, isLoading, error, reload } = useMyMetricsHistory(BODY_HISTORY_CODES, 365, Boolean(account));
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!scope) return;
    return subscribeCheckins(scope, () => refresh((value) => value + 1));
  }, [scope]);
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const closed = remote?.logStatus === "recorded" || Boolean(scope && loadCheckins(scope)[key]);
  const canRecordToday = Boolean(scope) && !closed && remote?.status.state !== "paused";
  const loadFailed = Boolean(account && error && error.status !== 404);
  const objective = patientObjective(motor, account);
  const snapshot = loadPlanSnapshot();
  const ownSnapshot = snapshot && verifiedPlanGoal({ plan: snapshot, isDemo: false }, motor, account) ? snapshot : null;
  const saved = objective ? null : ownSnapshot;
  const planHeightCm = ownSnapshot?.version === 1 ? ownSnapshot.heightCm : null;
  const kg = objective?.initialWeightKg ?? (saved?.version === 1 ? saved.weightKg : null);
  const date = remote?.startDate ?? saved?.startDate;
  const initial: WeightPoint | undefined = date && positive(kg) ? { date, kg, source: "plan" } : undefined;
  const weight = buildHomeBodyWeight(motor, account ? history : undefined,
    scope ? checkinHistory(scope, true) : {}, canRecordToday, isLoading, loadFailed, initial, planHeightCm, account ? measurements : undefined);
  const goal = objective?.targetWeightKg;
  const fallback = saved?.targetWeightKg;
  const target = positive(goal) ? { lo: goal, hi: goal }
    : weight.target ?? (positive(fallback) ? { lo: fallback, hi: fallback } : null);
  return { ...weight, target, reload };
}
