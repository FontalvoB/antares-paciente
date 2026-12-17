/**
 * Registro de capacidades de Explorar (AWA-210 y AWA-206).
 *
 * Única fuente de qué módulos existen, si están disponibles en este build, a
 * dónde llevan y con qué objeto o foto se muestran. Inicio (rail Explora y
 * "Ver todo") y la vista Explorar lo leen; ningún módulo sin implementación
 * real se marca como disponible. Los textos son claves i18n.
 */
import type { Screen } from "../../../types";
import podcastPhoto from "../../../assets/home-v2/podcast.webp";
import supplementsPhoto from "../../../assets/home-v2/supplements.webp";
import communityPhoto from "../../../assets/home-v2/community.webp";
import academyPhoto from "../../../assets/home-v2/academy.webp";
// Objetos 3D y fotos de Explorar: exports originales de Figma (P2 · 11 y 02 · Accesos).
import nutritionArt from "../../../assets/explore/nutrition.webp";
import exerciseArt from "../../../assets/explore/exercise.webp";
import medicationsArt from "../../../assets/explore/medications.webp";
import calendarArt from "../../../assets/profile-plan/year.webp";
import bagArt from "../../../assets/explore/bag.webp";
import sirenArt from "../../../assets/explore/siren.webp";
import moonArt from "../../../assets/explore/moon.webp";
import waterArt from "../../../assets/explore/water.webp";
import communityArt from "../../../assets/explore/community.webp";
import vitalsArt from "../../../assets/explore/vitals.webp";
import academyArt from "../../../assets/explore/academy.webp";
import podcastArt from "../../../assets/explore/podcast.webp";
import podcastFeature from "../../../assets/explore/podcast-feature.webp";
import supplementsArt from "../../../assets/explore/supplements.webp";
import sleepArt from "../../../assets/explore/sleep.webp";
import assessmentsArt from "../../../assets/explore/cuestionarios.webp";
import { statsChartOutline } from "ionicons/icons";

export type CapabilityId =
  | "community"
  | "podcast"
  | "supplements"
  | "academy"
  | "sleep"
  | "nutrition"
  | "exercise"
  | "medications"
  | "plan"
  | "goal"
  | "protocol"
  | "close-day"
  | "vitals"
  | "assessments"
  | "year"
  | "sos";

/** Destino real: una pantalla, los cuestionarios o el SOS (flujos propios). */
export type CapabilityTarget = { screen: Screen } | { flow: "tests" } | { flow: "panic" } | { flow: "supplements" };

/**
 * Arte de la tarjeta de Explorar: objeto 3D recortado (se pinta sobre su
 * círculo de color), foto (llena el círculo) o, si Figma no tiene objeto para
 * el módulo, un icono sobre el círculo perlado. `tint` es el color del círculo.
 */
export type CapabilityArt =
  | { kind: "object" | "photo"; src: string; tint: string }
  | { kind: "icon"; icon: string; tint: string };

interface CapabilityBase {
  id: CapabilityId;
  /** Nombre completo del módulo (títulos, avisos y lector de pantalla). */
  title: string;
  /** Nombre corto de la rejilla de Explorar: cabe en una línea a 320 pt. */
  label: string;
  /** Descripción del módulo (no son datos del paciente). */
  description: string;
  /** Otros nombres con que se busca el módulo; no se muestran. */
  aliases?: readonly string[];
  art: CapabilityArt;
  /** Foto del rail Explora de Inicio (export original de Figma). */
  photo?: string;
  /** Aparece en el rail Explora de Inicio. */
  rail?: boolean;
  /** Fijo en el Explora de Inicio, encima del rail: se ve sin deslizar de lado (AWA-234). */
  pinned?: boolean;
  /** Destacado editorial de Explorar (foto ancha). */
  feature?: { photo: string };
  /** Fecha (yyyy-mm-dd) en que el módulo se publicó: ordena por novedad. */
  since?: string;
  /** Dato real del paciente para el rail (p. ej. "2 tomas hoy"); clave i18n. */
  detail?: { text: string; params?: Record<string, string> };
}

export type Capability =
  | (CapabilityBase & { status: "available"; target: CapabilityTarget })
  | (CapabilityBase & { status: "upcoming" });

const tint = {
  mint: "#eaf7f0",
  iris: "#ecebfb",
  sky: "#e4f1fb",
  rose: "#fbeaf3",
  cream: "#fbf4e2",
  red: "#fde8ea",
  lilac: "#f1ecfb",
  aqua: "#e5f6f8",
} as const;

export const CAPABILITIES: readonly Capability[] = [
  // Disponibles, en el orden de la rejilla de Figma (P2 · 11) cuando aún no hay uso.
  {
    id: "nutrition", title: "Nutrición", label: "Nutrición", description: "Planes y menús con IA.",
    art: { src: nutritionArt, kind: "object", tint: tint.mint },
    status: "available", target: { screen: "wellness-diet" },
  },
  {
    id: "exercise", title: "Ejercicio", label: "Ejercicio", description: "Tu sesión de hoy y tu programa.",
    art: { src: exerciseArt, kind: "object", tint: tint.iris },
    status: "available", target: { screen: "wellness-exercise" },
  },
  {
    // AWA-220: «Control de medicamentos» no cabe en una línea de la rejilla; la loseta dice «Medicamentos».
    id: "medications", title: "Control de medicamentos", label: "Medicamentos", description: "Recordatorios, control y adherencia.",
    aliases: ["Medicación"],
    art: { src: medicationsArt, kind: "object", tint: tint.sky },
    status: "available", pinned: true, target: { screen: "medications" },
  },
  {
    id: "plan", title: "Tu Plan de Bienestar", label: "Programa", description: "Objetivo, etapas y progreso.",
    art: { src: calendarArt, kind: "object", tint: tint.rose },
    status: "available", target: { screen: "wellness-plan" },
  },
  {
    id: "goal", title: "Tu objetivo", label: "Metas", description: "Tu meta y cómo ajustarla.",
    art: { src: bagArt, kind: "object", tint: tint.cream },
    status: "available", target: { screen: "wellness-goal" },
  },
  {
    id: "protocol", title: "Protocolo de hoy", label: "Protocolo", description: "Los pasos de tu día.",
    art: { src: waterArt, kind: "object", tint: tint.aqua },
    status: "available", target: { screen: "protocol" },
  },
  {
    id: "close-day", title: "Cerrar el día", label: "Cierre", description: "Cuéntanos cómo te fue hoy.",
    art: { src: moonArt, kind: "object", tint: tint.lilac },
    status: "available", target: { screen: "wellness-checkin" },
  },
  {
    id: "vitals", title: "Signos vitales", label: "Vitales", description: "Mediciones y tendencias.",
    art: { src: vitalsArt, kind: "object", tint: tint.sky },
    status: "available", pinned: true, target: { screen: "wellness-vitals" },
  },
  {
    id: "assessments", title: "Evaluaciones de bienestar", label: "Evaluaciones", description: "Personalizan mejor tu plan.",
    // Arte propio publicado en la biblioteca del ERP ("Arte · Cuestionarios").
    art: { src: assessmentsArt, kind: "object", tint: tint.iris },
    status: "available", pinned: true, target: { flow: "tests" },
  },
  {
    id: "year", title: "Tu Progreso", label: "Progreso", description: "Tu año de 365 días.",
    art: { icon: statsChartOutline, kind: "icon", tint: tint.iris },
    status: "available", target: { screen: "wellness-year" },
  },
  // SOS: siempre disponible y siempre al final de la rejilla.
  {
    id: "sos", title: "SOS de emergencia", label: "SOS", description: "Ayuda inmediata y tus contactos.",
    art: { src: sirenArt, kind: "object", tint: tint.red },
    status: "available", target: { flow: "panic" },
  },
  // Sin implementación todavía (AWA-207, AWA-208…): Próximamente con Avisar.
  {
    id: "podcast", title: "Podcast", label: "Podcast", description: "Episodios de bienestar con resumen de Vita.",
    art: { src: podcastArt, kind: "object", tint: tint.iris },
    status: "upcoming", photo: podcastPhoto, rail: true, feature: { photo: podcastFeature },
  },
  {
    // AWA-233: el acceso nombra la acción; la rejilla conserva el nombre corto.
    id: "supplements", title: "Registrar suplemento o medicamento", label: "Suplementos", description: "Registro de suplementos, dosis y recordatorios.",
    art: { src: supplementsArt, kind: "object", tint: tint.lilac },
    status: "upcoming", photo: supplementsPhoto, rail: true,
  },
  {
    id: "academy", title: "Academia", label: "Academia", description: "Cursos cortos para tu plan de bienestar.",
    art: { src: academyArt, kind: "object", tint: tint.cream },
    status: "upcoming", photo: academyPhoto, rail: true,
  },
  // Comunidad: Próximamente en Explorar e Inicio por decisión del owner (Pase 2,
  // Figma P2 · 11/15); la pantalla `com` sigue existiendo para los accesos previos.
  // Inicio la habilita con `withCommunity` (AWA-219).
  {
    id: "community", title: "Comunidad", label: "Comunidad", description: "Clubs y retos con otros pacientes.",
    art: { src: communityArt, kind: "object", tint: tint.lilac },
    status: "upcoming", photo: communityPhoto, rail: true,
  },
  // "Dormir mejor" (Para hoy) aún no tiene módulo propio.
  {
    id: "sleep", title: "Dormir mejor", label: "Dormir", description: "Rutinas y consejos para descansar mejor.",
    art: { src: sleepArt, kind: "object", tint: tint.lilac },
    status: "upcoming",
  },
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

/** Orden de los fijos de Explora en Inicio: el del pedido de Luis (AWA-234). */
const PINNED_ORDER: readonly CapabilityId[] = ["vitals", "assessments", "medications"];

/** Fijos del Explora de Inicio: disponibles, en orden estable (el uso no los mueve). */
export const pinnedCapabilities = (items: readonly Capability[] = CAPABILITIES) =>
  PINNED_ORDER.flatMap((id) => items.filter((item) => item.id === id && item.pinned && item.status === "available"));

/**
 * Rejilla "Disponible" de Explorar (spec AWA-206): lo más usado primero; a
 * igual uso, el orden del registro. SOS se abre solo desde la navegación central.
 */
export function sortForGrid(items: readonly Capability[], usage: Readonly<Record<string, number>>): Capability[] {
  const order = new Map(items.map((item, index) => [item.id, index]));
  const available = items.filter((item) => item.status === "available" && item.id !== "sos");
  available.sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0) || order.get(a.id)! - order.get(b.id)!);
  return available;
}

/** Destacado editorial: el primer módulo del registro con foto de destacado. */
export function pickFeature(items: readonly Capability[]): Capability | null {
  return items.find((item) => item.feature) ?? null;
}

/** Quita tildes y mayúsculas para buscar ("nutricion" encuentra "Nutrición"). */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase();
}

/**
 * Búsqueda local de Explorar sobre los textos ya traducidos. Sin consulta
 * devuelve todo; cada palabra debe aparecer en el nombre o la descripción.
 */
export function matchCapabilities(
  items: readonly Capability[],
  query: string,
  translate: (key: string) => string = (key) => key,
): Capability[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((item) => {
    const haystack = fold([item.label, item.title, item.description, ...(item.aliases ?? [])].map(translate).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}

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
    // P2 · 13: hoja propia de Suplementos (sin ruta nueva), no Medicamentos.
    target: { flow: "supplements" },
    detail: supplements.dosesToday === 1
      ? { text: "1 toma hoy" }
      : supplements.dosesToday > 1
        ? { text: "{count} tomas hoy", params: { count: String(supplements.dosesToday) } }
        : { text: "Sin tomas hoy" },
  });
}

/**
 * Comunidad (AWA-219) ya es un módulo real (pantalla `com`, KAN-135). En Inicio
 * no se anuncia como "Próximamente": su tarjeta lleva a la Comunidad real.
 */
export function withCommunity(items: readonly Capability[]): Capability[] {
  return items.map((item) => item.id !== "community" ? item : {
    ...item,
    status: "available",
    target: { screen: "com" },
  });
}
