import { useDailyMedications } from "../../../hooks/useDailyMedications";

/**
 * Tomas de hoy de los suplementos activos (misma consulta y caché que
 * Medicamentos). Con el módulo habilitado y el dato cargado devuelve el conteo,
 * aunque sea 0, para que el paciente pueda registrar su primer suplemento
 * (AWA-208). `null` si el módulo no está habilitado o el dato no llegó.
 */
export function useSupplementsToday(): { dosesToday: number } | null {
  const medications = useDailyMedications();
  if (!medications.enabled || !medications.data) return null;
  const active = new Set(medications.data.treatments
    .filter((treatment) => treatment.productType === "supplement" && treatment.status === "active")
    .map((treatment) => treatment.id));
  const dosesToday = medications.data.doses
    .filter((dose) => active.has(dose.treatmentId) && dose.status !== "cancelled").length;
  return { dosesToday };
}
