import { toDisplayUnit } from "../../../utils/units";

/** Unidad de peso que eligió la persona (también decide cm/in en las medidas). */
export type WeightUnit = "kg" | "lb";

/** Kilogramos a la unidad elegida. Los datos se guardan siempre en kg. */
export const toWeightUnit = (kg: number, unit: WeightUnit) => toDisplayUnit(kg, "kilogram", unit === "lb");

/**
 * Cambia «kg» por «lb» en un texto ya traducido, para no duplicar cada clave
 * de i18n por unidad. Respeta «kg/m²»: el IMC se define en kilogramos.
 */
export const inWeightUnit = (text: string, unit: WeightUnit) =>
  unit === "lb" ? text.replace(/\bkg\b(?!\/)/g, "lb") : text;
