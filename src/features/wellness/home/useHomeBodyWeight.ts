import { useEffect, useState } from "react";
import { useApp } from "../../../context/AppContext";
import { useMyMetricsHistory } from "../../../hooks/useMyMetricsHistory";
import type { MetricsHistoryDto } from "../../../services/program/types";
import { computeBmi } from "../../../utils/body-composition";
import { checkinHistory, closeDayScope, loadCheckins, subscribeCheckins } from "../checkin/checkin-store";
import type { DailyCheckin } from "../checkin/close-day";
import type { MotorDayView } from "./home-today";

export type WeightPoint = { date: string; kg: number; source: "close-day" | "clinical" };

export function buildHomeBodyWeight(
  motor: MotorDayView, history: MetricsHistoryDto | undefined,
  local: Record<string, DailyCheckin>, canRecordToday: boolean, loading = false,
) {
  const byDate = new Map<string, WeightPoint>();
  const add = (date: string, kg: number | null | undefined, source: WeightPoint["source"]) => {
    if (date && typeof kg === "number" && Number.isFinite(kg) && kg > 0) byDate.set(date, { date, kg, source });
  };
  const metrics = Array.isArray(history?.metrics) ? history.metrics : [];
  for (const point of metrics.find(({ code }) => code.toLowerCase() === "weight")?.points ?? [])
    add(point.date, point.value, "clinical");
  for (const [date, input] of Object.entries(local)) add(date, input.weightKg, "close-day");
  if (motor.kind === "ready") {
    // Ante un cierre ya confirmado por el Motor se prefiere ese dato al caché local.
    for (const log of motor.day.sync?.logs ?? []) add(log.date, log.weightKg, "close-day");
  }
  const trend = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  const latest = trend.at(-1) ?? null;
  const previous = trend.at(-2) ?? null;
  const heightCm = history?.heightCm;
  const heightM = typeof heightCm === "number" && Number.isFinite(heightCm) && heightCm > 0 ? heightCm / 100 : null;
  const bmi = computeBmi(latest?.kg, heightM);
  const category: "under" | "reference" | "over" | "obesity" | null = bmi === null ? null : bmi < 18.5 ? "under" : bmi < 25 ? "reference" : bmi < 30 ? "over" : "obesity";
  return { status: loading ? "loading" as const : "ready" as const, latest, previous, trend, heightM, bmi, category, canRecordToday };
}

export function useHomeBodyWeight(motor: MotorDayView, account: string | null) {
  const { user } = useApp();
  const { scope, key } = closeDayScope(motor, user, undefined, account);
  const { history, isLoading } = useMyMetricsHistory(["weight"], undefined, Boolean(account));
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!scope) return;
    return subscribeCheckins(scope, () => refresh((value) => value + 1));
  }, [scope]);
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const closed = remote?.logStatus === "recorded" || Boolean(scope && loadCheckins(scope)[key]);
  const canRecordToday = Boolean(scope) && !closed && remote?.status.state !== "paused";
  return buildHomeBodyWeight(motor, account ? history : undefined, scope ? checkinHistory(scope, true) : {}, canRecordToday, isLoading);
}
