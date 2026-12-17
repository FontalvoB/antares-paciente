import { computeBmi } from "../../../utils/body-composition";

/**
 * IMC de la vista Salud (AWA-217). Cálculo y clasificación puros, sin React.
 *
 * Fórmula: peso (kg) ÷ estatura (m)², redondeado a 1 decimal. Las categorías
 * son las seis de la OMS para adultos; en menores de 18 años la tabla no
 * aplica y no se devuelve categoría. Sin estatura no hay IMC: nunca se estima.
 */

export type WhoBmiCategory = "under" | "normal" | "over" | "obesity1" | "obesity2" | "obesity3";

/** Tabla de la OMS para adultos. `max` es exclusivo (25,0 ya es sobrepeso). */
export const WHO_BMI_CATEGORIES: readonly { id: WhoBmiCategory; label: string; min: number | null; max: number | null }[] = [
  { id: "under", label: "Bajo peso", min: null, max: 18.5 },
  { id: "normal", label: "Peso normal", min: 18.5, max: 25 },
  { id: "over", label: "Sobrepeso", min: 25, max: 30 },
  { id: "obesity1", label: "Obesidad grado I", min: 30, max: 35 },
  { id: "obesity2", label: "Obesidad grado II", min: 35, max: 40 },
  { id: "obesity3", label: "Obesidad grado III", min: 40, max: null },
];

/** Edad desde la que aplica la tabla de adultos. */
export const ADULT_AGE = 18;

/** IMC con 1 decimal, o null si falta el peso o la estatura (o no son plausibles). */
export function bmiValue(weightKg: number | null | undefined, heightM: number | null | undefined): number | null {
  const bmi = computeBmi(weightKg, heightM);
  return bmi === null ? null : Math.round(bmi * 10) / 10;
}

/**
 * Categoría de la OMS para un IMC ya redondeado. `age` desconocida (null) se
 * trata como adulto: el programa es para adultos y la ficha no siempre trae la
 * fecha de nacimiento. Con edad < 18 no hay categoría.
 */
export function whoBmiCategory(bmi: number | null, age: number | null = null): WhoBmiCategory | null {
  if (bmi === null || !Number.isFinite(bmi) || bmi <= 0) return null;
  if (age !== null && age < ADULT_AGE) return null;
  return WHO_BMI_CATEGORIES.find(({ max }) => max === null || bmi < max)!.id;
}

/** Edad cumplida a `today` desde una fecha `yyyy-mm-dd`. null si la fecha no sirve. */
export function ageOn(birthDate: string | null | undefined, today: string): number | null {
  const birth = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate ?? "");
  const now = /^(\d{4})-(\d{2})-(\d{2})/.exec(today);
  if (!birth || !now) return null;
  const [by, bm, bd] = birth.slice(1).map(Number);
  const [ny, nm, nd] = now.slice(1).map(Number);
  let age = ny - by;
  if (nm < bm || (nm === bm && nd < bd)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

/** Lo que pesa la tabla de adultos en la escala visual (15 a 45). */
export const BMI_SCALE = { min: 15, max: 45 } as const;
