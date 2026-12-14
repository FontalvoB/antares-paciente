import type { ProtocolRewards } from "../protocol/protocol-rewards-api";
import { localISODate, parseLocalDate, PROTOCOL_STEPS } from "../state/wellness-home-store";
import type { HomeToday, MotorDayView } from "./home-today";
import type { useHomeBodyWeight } from "./useHomeBodyWeight";
import { weightGoalProgress } from "./weight-goal";

export interface HomeInsight { headline: string; detail: string }

/** Dos semanas completas sin el día en curso ni el cofre. No tratamos una semana sin datos como cero. */
export function activityChange(snapshot: ProtocolRewards, date: string, startDate?: string) {
  const cursor = parseLocalDate(date);
  if (!cursor || !startDate || !parseLocalDate(startDate) || snapshot.today.localDate !== date ||
    !Array.isArray(snapshot.history)) return null;
  const byDate = new Map(snapshot.history.map(day => [day.localDate, day.steps]));
  const activities = PROTOCOL_STEPS.filter(({ id }) => id !== "chest");
  let recent = 0;
  let previous = 0;
  for (let offset = 1; offset <= 14; offset++) {
    cursor.setDate(cursor.getDate() - 1);
    const key = localISODate(cursor);
    if (key < startDate) return null;
    const steps = byDate.get(key);
    const count = activities.filter(({ id }) => steps?.[id] !== undefined).length;
    if (offset <= 7) recent += count;
    else previous += count;
  }
  return recent && previous ? recent - previous : null;
}

export function homeInsights(
  today: HomeToday, snapshot: ProtocolRewards | undefined, motor: MotorDayView,
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "start" | "latest" | "target">,
  format: (n: number) => string, t: (key: string, params?: Record<string, string>) => string,
): HomeInsight[] {
  const insights: HomeInsight[] = [];
  const day = motor.kind === "ready" && !motor.stale ? motor.day : null;
  const change = snapshot && today.steps && activityChange(snapshot, today.date, day?.startDate);
  if (change) {
    const n = format(Math.abs(change));
    insights.push(change > 0 ? {
      headline: change === 1 ? t("1 actividad más") : t("{n} actividades más", { n }),
      detail: t("en 7 días. ¡Sigue así!"),
    } : {
      headline: change === -1 ? t("1 actividad menos") : t("{n} actividades menos", { n }),
      detail: t("en 7 días. Hoy puedes retomar."),
    });
  }

  const { start, latest, target } = weight;
  if (latest && start && latest.date > start.date && (!day?.startDate || start.date >= day.startDate)) {
    const progress = target && weightGoalProgress(start, latest, target);
    const delta = Math.round((latest.kg - start.kg) * 10) / 10;
    if (progress?.inside && target && !weightGoalProgress(start, start, target).inside) {
      insights.push({ headline: t("Meta alcanzada"), detail: t("Peso en objetivo") });
    } else if (progress && progress.closer > 0) {
      insights.push({ headline: t("{n} kg más cerca", { n: format(progress.closer) }), detail: t("de tu meta de peso") });
    } else if (delta) {
      const n = format(Math.abs(delta));
      insights.push({
        headline: delta < 0 ? t("{n} kg menos", { n }) : t("{n} kg más", { n }),
        detail: t("desde tu primer peso"),
      });
    }
  }

  const logs = day?.sync?.logs.filter(log => log.date <= today.date && (!day.startDate || log.date >= day.startDate) &&
    Number.isFinite(log.adherence) && log.adherence >= 0 && log.adherence <= 1)
    .sort((a, b) => b.day - a.day);
  if (logs && logs.length >= 2 && logs[0].date > logs[1].date) {
    const current = Math.round(logs[0].adherence * 100);
    const prior = Math.round(logs[1].adherence * 100);
    if (current !== prior) insights.push({
      headline: t("Del {from} al {to}", { from: format(prior) + "%", to: format(current) + "%" }),
      detail: current > prior ? t("en tu plan. ¡Buen avance!") : t("en tu plan. Paso a paso."),
    });
  }
  return insights;
}

/**
 * Datos de hoy para la onda cuando todavía no hay avance que comparar: lo que
 * queda del día, la distancia a la meta de peso y el día del plan. Todo sale
 * de datos reales; si no hay ninguno, una invitación a registrar el día.
 */
export function homeTodayInsights(
  today: HomeToday,
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "latest" | "target">,
  totalDays: number,
  format: (n: number) => string, t: (key: string, params?: Record<string, string>) => string,
): HomeInsight[] {
  const insights: HomeInsight[] = [];
  const steps = today.steps;
  if (steps && steps.goal > 0) {
    const left = Math.max(0, steps.goal - steps.value);
    insights.push(left === 0
      ? { headline: t("Día completo"), detail: t("Hiciste todo tu plan de hoy.") }
      : steps.value === 0
        ? { headline: t("{n} actividades", { n: format(left) }), detail: t("te esperan hoy") }
        : { headline: t("{done} de {total} hoy", { done: format(steps.value), total: format(steps.goal) }), detail: t("Vas por buen camino.") });
  }
  const { latest, target } = weight;
  if (latest && target) {
    const distance = weightGoalProgress(latest, latest, target);
    insights.push(distance.inside
      ? { headline: t("En tu rango"), detail: t("de peso objetivo") }
      : { headline: t("{n} kg", { n: format(distance.away) }), detail: t("para tu meta de peso") });
  }
  if (today.day !== null && totalDays > 0) {
    insights.push({ headline: t("Día {day} de {total}", { day: format(today.day), total: format(totalDays) }), detail: t("de tu plan") });
  }
  if (!insights.length) insights.push({ headline: t("Tu progreso"), detail: t("aparece al registrar tu día") });
  return insights;
}
