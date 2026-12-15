import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchMyEffectInsights, fetchMySupplementInsights } from "../utils/medicationInsightsApi";

export const medicationInsightsKeys = {
  effects: (owner: string | null | undefined) => ["medications", "effect-insights", owner] as const,
  supplements: (owner: string | null | undefined) => ["medications", "supplement-insights", owner] as const,
};

/** Resumen de los reportes de síntomas. Sin cuenta o sin el módulo habilitado no consulta nada. */
export function useEffectInsights(owner: string | null | undefined) {
  return useQuery({
    queryKey: medicationInsightsKeys.effects(owner), enabled: Boolean(owner), retry: false, staleTime: 30_000,
    queryFn: ({ signal }) => fetchMyEffectInsights(owner!, signal),
  });
}

export function useSupplementInsights(owner: string | null | undefined) {
  return useQuery({
    queryKey: medicationInsightsKeys.supplements(owner), enabled: Boolean(owner), retry: false, staleTime: 30_000,
    queryFn: ({ signal }) => fetchMySupplementInsights(owner!, signal),
  });
}

/** Tras guardar un reporte o una toma, los resúmenes ya no valen: se vuelven a pedir. */
export function useInvalidateMedicationInsights() {
  const client = useQueryClient();
  return (owner: string | null | undefined) =>
    Promise.all([
      client.invalidateQueries({ queryKey: medicationInsightsKeys.effects(owner) }),
      client.invalidateQueries({ queryKey: medicationInsightsKeys.supplements(owner) }),
    ]);
}
