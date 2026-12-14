import type { WeightPoint, WeightTarget } from "./useHomeBodyWeight";

/** Límite más cercano al peso, o null si ya está en el rango. */
export function goalEdge(kg: number, target: WeightTarget | null) {
  if (!target) return null;
  if (target.hi !== null && kg > target.hi) return target.hi;
  if (target.lo !== null && kg < target.lo) return target.lo;
  return null;
}

export function weightGoalProgress(start: WeightPoint, latest: WeightPoint, target: WeightTarget) {
  const edge = goalEdge(latest.kg, target);
  if (edge === null) return { inside: true, away: 0, closer: 0, share: 1 };

  const away = Math.round(Math.abs(latest.kg - edge) * 10) / 10;
  const startAway = (start.kg - edge) * Math.sign(latest.kg - edge);
  // Solo hay avance si el inicio estaba del mismo lado del rango y más lejos.
  const closer = start.date !== latest.date && startAway > away
    ? Math.round((startAway - away) * 10) / 10 : 0;
  return { inside: false, away, closer, share: closer > 0 ? Math.min(1, closer / startAway) : 0 };
}

export function formatWeightTarget(
  target: WeightTarget,
  format: (kg: number) => string,
  t: (source: string, params?: Record<string, string>) => string,
) {
  if (target.lo !== null && target.hi !== null) {
    if (target.lo === target.hi) return t("{value} kg", { value: format(target.lo) });
    return t("{lo}–{hi} kg", { lo: format(target.lo), hi: format(target.hi) });
  }
  return target.hi !== null
    ? t("Hasta {value} kg", { value: format(target.hi) })
    : t("Desde {value} kg", { value: format(target.lo!) });
}
