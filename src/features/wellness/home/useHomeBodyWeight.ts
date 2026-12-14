import { useEffect, useState } from "react";
import { useApp } from "../../../context/AppContext";
import { useMyMetricsHistory } from "../../../hooks/useMyMetricsHistory";
import type { MetricsHistoryDto } from "../../../services/program/types";
import { computeBmi } from "../../../utils/body-composition";
import { checkinHistory, closeDayScope, loadCheckins, subscribeCheckins } from "../checkin/checkin-store";
import type { DailyCheckin } from "../checkin/close-day";
import { loadPlanSnapshot } from "../state/wellness-home-store";
import { verifiedPlanGoal } from "./home-plan-goal";
import type { MotorDayView } from "./home-today";

export type WeightPoint = { date: string; kg: number; source: "close-day" | "clinical" };
/** Rango objetivo de la serie clínica de peso (`target` del contrato), si el equipo lo definió. */
export type WeightTarget = { lo: number | null; hi: number | null };

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

export function buildHomeBodyWeight(
  motor: MotorDayView, history: MetricsHistoryDto | undefined,
  local: Record<string, DailyCheckin>, canRecordToday: boolean, loading = false, loadFailed = false,
) {
  const byDate = new Map<string, WeightPoint>();
  const add = (date: string, kg: number | null | undefined, source: WeightPoint["source"]) => {
    if (date && typeof kg === "number" && Number.isFinite(kg) && kg > 0) byDate.set(date, { date, kg, source });
  };
  const metrics = Array.isArray(history?.metrics) ? history.metrics : [];
  const series = metrics.find(({ code }) => code.toLowerCase() === "weight");
  for (const point of series?.points ?? []) add(point.date, point.value, "clinical");
  const lo = positive(series?.target?.lo) ? series.target.lo : null;
  const hi = positive(series?.target?.hi) ? series.target.hi : null;
  const target: WeightTarget | null = lo === null && hi === null || lo !== null && hi !== null && lo > hi ? null : { lo, hi };
  for (const [date, input] of Object.entries(local)) add(date, input.weightKg, "close-day");
  if (motor.kind === "ready") {
    // Ante un cierre ya confirmado por el Motor se prefiere ese dato al caché local.
    for (const log of motor.day.sync?.logs ?? []) add(log.date, log.weightKg, "close-day");
  }
  const seriesByDate = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const trend = seriesByDate.slice(-8);
  const from = motor.kind === "ready" ? motor.day.startDate : undefined;
  const start = seriesByDate.find(point => !from || point.date >= from) ?? null;
  const latest = trend.at(-1) ?? null;
  const previous = trend.at(-2) ?? null;
  const heightCm = history?.heightCm;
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

export function useHomeBodyWeight(motor: MotorDayView, account: string | null) {
  const { user } = useApp();
  const { scope, key } = closeDayScope(motor, user, undefined, account);
  const { history, isLoading, error, reload } = useMyMetricsHistory(["weight"], undefined, Boolean(account));
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!scope) return;
    return subscribeCheckins(scope, () => refresh((value) => value + 1));
  }, [scope]);
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const closed = remote?.logStatus === "recorded" || Boolean(scope && loadCheckins(scope)[key]);
  const canRecordToday = Boolean(scope) && !closed && remote?.status.state !== "paused";
  const loadFailed = Boolean(account && error && error.status !== 404);
  const weight = buildHomeBodyWeight(motor, account ? history : undefined,
    scope ? checkinHistory(scope, true) : {}, canRecordToday, isLoading, loadFailed);
  const plan = loadPlanSnapshot();
  // Solo el objetivo de esta cuenta y del plan vigente puede suplir un rango clínico ausente.
  const kg = plan && verifiedPlanGoal({ plan, isDemo: false }, motor, account) ? plan.targetWeightKg : null;
  const target = weight.target ?? (positive(kg) ? { lo: kg, hi: kg } : null);
  return { ...weight, target, reload };
}
