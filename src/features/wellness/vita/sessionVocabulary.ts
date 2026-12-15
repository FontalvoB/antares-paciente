import { toLocalISODate } from "../../../utils/dates";
import { ApiError } from "../../../utils/apiClient";
import { fetchMedicationCapabilities, fetchMyMedications } from "../../../utils/medicationsApi";

// El SDK sustituye el vocabulario del agente durante la conversación.
const modules = {
  es: ["nutrición", "historial", "hidratación", "signos vitales", "glucosa", "suplementos",
    "medicación", "cierre del día", "estado de ánimo", "protocolo", "ejercicio", "kilocalorías", "mililitros"],
  en: ["nutrition", "history", "hydration", "vital signs", "glucose", "supplements",
    "medication", "daily check-in", "mood", "protocol", "exercise", "kilocalories", "milliliters"],
};

/** Datos efímeros de una sola sesión. Nunca enviar IDs, pauta, dosis ni instrucciones. */
export async function sessionVocabulary(owner: string | null, language: "es" | "en", signal?: AbortSignal) {
  const following = language === "en" ? "following" : "siguiendo";
  const base = ["Vita", "Agentic Wellness", ...modules[language], following];
  if (!owner || signal?.aborted) return base;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort",cancel,{once:true});
  const timer = setTimeout(cancel, 800);
  try {
    const result = await fetchMedicationCapabilities(owner,controller.signal);
    const access = result?.modules?.medications;
    if (controller.signal.aborted || access?.enabled !== true || access.canView !== true) return base;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const today = toLocalISODate();
    const data = await fetchMyMedications(owner,today,zone,controller.signal);
    if (controller.signal.aborted || data?.access?.enabled !== true) return base;
    const terms = new Map(base.map(name => [name.toLowerCase(),name]));
    for (const item of data.treatments) {
      if (item.status !== "active" || item.startDate > today || (item.endDate && item.endDate < today) ||
          !["medication","vitamin","supplement"].includes(item.productType)) continue;
      if (typeof item.name !== "string") continue;
      const name = item.name.normalize("NFC").trim();
      if (name.length < 3 || name.length > 40 ||
          !/^[\p{L}]+(?:[ -][\p{L}]+){0,3}$/u.test(name)) continue;
      if (!terms.has(name.toLowerCase())) terms.set(name.toLowerCase(),name);
      // Conservar los 35 nombres de tratamiento si se alcanza el límite del ASR.
      if (terms.size > 50) {
        terms.delete(following);
        break;
      }
    }
    return [...terms.values()];
  } catch (error) {
    // El vocabulario personal es opcional si falla el acceso o vence el plazo.
    if (controller.signal.aborted || error instanceof ApiError || error instanceof TypeError) return base;
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
