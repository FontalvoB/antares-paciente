import { useDailyMedications } from "../../../hooks/useDailyMedications";

/**
 * Suplementos activos del paciente en Medicamentos (misma consulta y caché que
 * esa pantalla). `null` si el módulo no está habilitado para la cuenta, no hay
 * suplementos activos o el dato no llegó: entonces no se afirma nada.
 */
export function useSupplementsToday(): { dosesToday: number } | null {
  const medications = useDailyMedications();
  if (!medications.enabled || !medications.data) return null;
  const active = new Set(medications.data.treatments
    .filter((treatment) => treatment.productType === "supplement" && treatment.status === "active")
    .map((treatment) => treatment.id));
  if (!active.size) return null;
  const dosesToday = medications.data.doses
    .filter((dose) => active.has(dose.treatmentId) && dose.status !== "cancelled").length;
  return { dosesToday };
}
