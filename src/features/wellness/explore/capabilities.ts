/**
 * Registro de capacidades de Explorar (AWA-210; base para el hub de AWA-206).
 *
 * Única fuente de qué módulos existen, si están disponibles en este build y a
 * dónde llevan. Inicio (rail Explora y "Ver todo") lo lee; ningún módulo sin
 * implementación real se marca como disponible. Los textos son claves i18n.
 */
import type { Screen } from "../../../types";
import podcastPhoto from "../../../assets/home-v2/podcast.webp";
import supplementsPhoto from "../../../assets/home-v2/supplements.webp";
import communityPhoto from "../../../assets/home-v2/community.webp";

export type CapabilityId =
  | "community"
  | "podcast"
  | "supplements"
  | "academy"
  | "sleep"
  | "nutrition"
  | "exercise"
  | "protocol"
  | "close-day"
  | "vitals"
  | "medications"
  | "assessments"
  | "plan"
  | "year";

/** Destino real: una pantalla del paciente o los cuestionarios (flujo propio). */
export type CapabilityTarget = { screen: Screen } | { flow: "tests" };

interface CapabilityBase {
  id: CapabilityId;
  title: string;
  /** Descripción del módulo (no son datos del paciente). */
  description: string;
  /** Foto del rail Explora (export original de Figma). */
  photo?: string;
  /** Aparece en el rail Explora de Inicio. */
  rail?: boolean;
  /** Fecha (yyyy-mm-dd) en que el módulo se publicó: ordena por novedad. */
  since?: string;
  /** Dato real del paciente para el rail (p. ej. "2 tomas hoy"); clave i18n. */
  detail?: { text: string; params?: Record<string, string> };
}

export type Capability =
  | (CapabilityBase & { status: "available"; target: CapabilityTarget })
  | (CapabilityBase & { status: "upcoming" });

export const CAPABILITIES: readonly Capability[] = [
  {
    id: "community", title: "Comunidad", description: "Publicaciones, amigos y apoyo.",
    status: "available", target: { screen: "com" }, photo: communityPhoto, rail: true, since: "2026-10-01",
  },
  // Sin implementación todavía (AWA-207, AWA-208): Próximamente con Avisar.
  { id: "podcast", title: "Podcast", description: "Episodios de bienestar con resumen de Vita.", status: "upcoming", photo: podcastPhoto, rail: true },
  { id: "supplements", title: "Suplementos", description: "Registro de suplementos, dosis y recordatorios.", status: "upcoming", photo: supplementsPhoto, rail: true },
  { id: "academy", title: "Academia", description: "Cursos cortos para tu plan de bienestar.", status: "upcoming", rail: true },
  // "Dormir mejor" (Para hoy) aún no tiene módulo propio.
  { id: "sleep", title: "Dormir mejor", description: "Rutinas y consejos para descansar mejor.", status: "upcoming" },
  { id: "nutrition", title: "Nutrición", description: "Planes y menús con IA.", status: "available", target: { screen: "wellness-diet" } },
  { id: "exercise", title: "Ejercicio", description: "Tu sesión de hoy y tu programa.", status: "available", target: { screen: "wellness-exercise" } },
  { id: "protocol", title: "Protocolo de hoy", description: "Los pasos de tu día.", status: "available", target: { screen: "protocol" } },
  { id: "close-day", title: "Cerrar el día", description: "Cuéntanos cómo te fue hoy.", status: "available", target: { screen: "wellness-checkin" } },
  { id: "vitals", title: "Signos vitales", description: "Mediciones y tendencias.", status: "available", target: { screen: "wellness-vitals" } },
  { id: "medications", title: "Medicamentos", description: "Recordatorios, control y adherencia.", status: "available", target: { screen: "medications" } },
  { id: "assessments", title: "Cuestionarios", description: "Personalizan mejor tu plan.", status: "available", target: { flow: "tests" } },
  { id: "plan", title: "Tu Plan de Bienestar", description: "Objetivo, etapas y progreso.", status: "available", target: { screen: "wellness-plan" } },
  { id: "year", title: "Tu Progreso", description: "Tu año de 365 días.", status: "available", target: { screen: "wellness-year" } },
];

/**
 * Orden del rail: disponibles por uso y novedad; Próximamente siempre al final
 * (en el orden del registro).
 */
export function sortForRail(items: readonly Capability[], usage: Readonly<Record<string, number>>): Capability[] {
  const available = items.filter((item) => item.status === "available");
  const upcoming = items.filter((item) => item.status === "upcoming");
  available.sort((a, b) =>
    (usage[b.id] ?? 0) - (usage[a.id] ?? 0) || (b.since ?? "").localeCompare(a.since ?? ""));
  return [...available, ...upcoming];
}

export const railCapabilities = (usage: Readonly<Record<string, number>>, items: readonly Capability[] = CAPABILITIES) =>
  sortForRail(items.filter((item) => item.rail), usage);

/**
 * Suplementos (AWA-208) aún no tiene módulo propio, pero si el paciente ya
 * tiene suplementos activos en Medicamentos, ese registro real está disponible:
 * la tarjeta lleva ahí con sus tomas de hoy en lugar de prometer "Próximamente".
 */
export function withSupplements(items: readonly Capability[], supplements: { dosesToday: number } | null): Capability[] {
  if (!supplements) return [...items];
  return items.map((item) => item.id !== "supplements" ? item : {
    ...item,
    status: "available",
    target: { screen: "medications" },
    detail: supplements.dosesToday === 1
      ? { text: "1 toma hoy" }
      : supplements.dosesToday > 1
        ? { text: "{count} tomas hoy", params: { count: String(supplements.dosesToday) } }
        : { text: "Sin tomas hoy" },
  });
}
