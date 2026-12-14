import type { ProtocolRewards } from "../protocol/protocol-rewards-api";
import { localISODate, parseLocalDate, PROTOCOL_STEPS } from "../state/wellness-home-store";
import type { HomeToday } from "./home-today";
import type { useHomeBodyWeight } from "./useHomeBodyWeight";
import { weightGoalProgress } from "./weight-goal";

export interface HomeInsight { headline: string; detail: string }

/** Ventanas de siete fechas del plan. No cuenta el cofre como actividad ni duplica hoy. */
export function recentActivity(snapshot: ProtocolRewards, date: string, startDate?: string) {
  const end = parseLocalDate(date);
  if (!end || snapshot.today.localDate !== date || !Array.isArray(snapshot.history)) return null;
  const byDate = new Map(snapshot.history.map(day => [day.localDate, day.steps]));
  byDate.set(date, snapshot.today.steps);
  const activities = PROTOCOL_STEPS.filter(({ id }) => id !== "chest");
  let recent = 0;
  let previous = 0;
  for (let offset = 0; offset < 14; offset++) {
    const key = localISODate(end);
    if (startDate && key < startDate) break;
    const steps = byDate.get(key);
    const count = activities.filter(({ id }) => steps?.[id] !== undefined).length;
    if (offset < 7) recent += count;
    else previous += count;
    if (offset === 13 && startDate && previous > 0 && recent > previous) return { recent, gain: recent - previous };
    end.setDate(end.getDate() - 1);
  }
  return { recent, gain: 0 };
}

export function homeInsights(
  today: HomeToday, snapshot: ProtocolRewards | undefined, startDate: string | undefined,
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "start" | "latest" | "target">,
  exerciseMinutes: number | null, format: (n: number) => string,
  t: (key: string, params?: Record<string, string>) => string,
): HomeInsight[] {
  const insights: HomeInsight[] = [];
  const activity = snapshot && today.steps && recentActivity(snapshot, today.date, startDate);
  if (activity?.gain) {
    insights.push({
      headline: activity.gain === 1 ? t("1 actividad más") : t("{n} actividades más", { n: format(activity.gain) }),
      detail: t("que en los 7 días previos"),
    });
  }
  const { start, latest, target } = weight;
  if (latest && start && target && (!startDate || start.date >= startDate)) {
    const { inside, closer } = weightGoalProgress(start, latest, target);
    if (inside) insights.push({ headline: t("Meta alcanzada"), detail: t("Peso en objetivo") });
    else if (closer > 0) insights.push({
      headline: t("{n} kg más cerca", { n: format(closer) }),
      detail: t("de tu meta de peso"),
    });
  }
  if (activity?.recent && !activity.gain) insights.push({
    headline: activity.recent === 1 ? t("1 actividad") : t("{n} actividades", { n: format(activity.recent) }),
    detail: t("en los últimos 7 días"),
  });
  if (exerciseMinutes && !today.completedStepIds?.includes("exercise")) {
    insights.push({ headline: t("{minutes} min", { minutes: format(exerciseMinutes) }), detail: t("de ejercicio para hoy") });
  }
  return insights;
}
