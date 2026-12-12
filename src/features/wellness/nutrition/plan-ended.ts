/**
 * El plan de 30 días terminó si hoy (fecha local) es posterior a su `endDate`.
 * El backend sigue devolviendo `status: "Active"` con `currentDay` fijo tras el
 * fin, así que la app decide por la fecha (UX_MAP §Nutrición).
 */
export function nutritionPlanEnded(
  plan: { endDate?: string | null } | null | undefined,
  todayIso: string,
): boolean {
  const end = plan?.endDate?.slice(0, 10);
  return Boolean(end && /^\d{4}-\d{2}-\d{2}$/.test(end) && todayIso > end);
}
