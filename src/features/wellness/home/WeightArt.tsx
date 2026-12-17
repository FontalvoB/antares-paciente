import { chatbubbleEllipsesOutline, calendarClearOutline, bodyOutline, giftOutline, trophyOutline } from "ionicons/icons";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";
import { PearlArt } from "./InsightArt";

/**
 * Decoración de secciones DENTRO de Salud. Misma regla que Síntomas y
 * Suplementos (17-12-2026): los objetos 3D son solo para ENTRAR a un módulo;
 * aquí van ionicons del set de marcas con la forma perlada. Si el icono es de
 * un módulo, sale de MODULE_MARKS; si no, no puede repetir la marca de otro.
 */
export const WEIGHT_ART = {
  scale: MODULE_MARKS.weight,
  pace: MODULE_MARKS.pace,
  goal: MODULE_MARKS.goal,
  // El IMC es del cuerpo, no de Vitales (reloj) ni de Acelerar (velocímetro).
  bmi: { icon: bodyOutline, accent: "amber" },
  calendar: { icon: calendarClearOutline, accent: "iris" },
  team: { icon: chatbubbleEllipsesOutline, accent: "iris" },
  // Hitos de constancia: por alcanzar (atenuado) y alcanzado.
  chest: { icon: giftOutline, accent: "amber" },
  chestOpen: { icon: trophyOutline, accent: "amber" },
} as const satisfies Record<string, { icon: string; accent: string }>;
export type WeightArtName = keyof typeof WEIGHT_ART;

/** Decorativa: el texto de al lado dice lo mismo. */
export function WeightArt({ name, size = "md", dim = false }: { name: WeightArtName; size?: "sm" | "md" | "lg" | "xl"; dim?: boolean }) {
  return <PearlArt {...WEIGHT_ART[name]} size={size} dim={dim} className="hm2-wt-art" data-weight-art={name} />;
}
