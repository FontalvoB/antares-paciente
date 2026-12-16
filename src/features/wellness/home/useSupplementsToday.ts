import { useDailyMedications } from "../../../hooks/useDailyMedications";

/**
 * Tomas de hoy de los suplementos activos (misma consulta y caché que
 * Medicamentos). Con el módulo habilitado y el dato cargado devuelve el conteo,
 * aunque sea 0, para que el paciente pueda registrar su primer suplemento
 * (AWA-208). Distingue un módulo deshabilitado de una consulta sin datos aún.
 */
export function useSupplementsToday(): { status: "loading" | "off" } | { status: "ready"; dosesToday: number } {
  const medications = useDailyMedications();
  if (medications.capabilityLoading) return { status: "loading" };
  if (!medications.enabled) return { status: "off" };
  if (!medications.data) return { status: "loading" };
  const active = new Set(medications.data.treatments
    // AWA-245: las vitaminas registradas en el mismo formulario cuentan como suplementos.
    .filter((treatment) => treatment.productType !== "medication" && treatment.status === "active")
    .map((treatment) => treatment.id));
  const dosesToday = medications.data.doses
    .filter((dose) => active.has(dose.treatmentId) && dose.status !== "cancelled").length;
  return { status: "ready", dosesToday };
}
