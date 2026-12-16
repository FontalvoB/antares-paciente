import { SYMPTOMS } from "./close-day";
import type { DailyCheckin } from "./close-day";

/**
 * AWA-199: reglas de los controles visuales de "Cerrar el día".
 *
 * Los controles nuevos se traducen aquí al modelo vigente (`DailyCheckin`) sin
 * cambiar tipos ni significado: Todo/Casi/Poco son porcentajes de adherencia,
 * el sueño sigue siendo horas decimales y "Ninguno" es la lista vacía.
 * Ánimo y "Dolor de cabeza" no existen en el contrato y no se capturan.
 */

export type SymptomId = DailyCheckin["symptoms"][number];
export const SYMPTOM_IDS = Object.keys(SYMPTOMS) as SymptomId[];

/** Sueño: 4–10 h en pasos de 15 min (decisión de Luis, 2026-12-09). */
export const SLEEP_RANGE = { min: 4, max: 10, step: 0.25 } as const;
export const ENERGY_LEVELS = [1, 2, 3, 4, 5] as const;
export const PAIN_RANGE = { min: 0, max: 10 } as const;

/** Adherencia visual → `adherence` (0–100). Mapeo exacto aprobado. */
export const ADHERENCE_LEVELS = { all: 100, most: 70, little: 30 } as const;
export type AdherenceLevel = keyof typeof ADHERENCE_LEVELS;
export const ADHERENCE_LABELS: Record<AdherenceLevel, string> = {
  all: "Todo",
  most: "Casi",
  little: "Poco",
};

/**
 * AWA-247: proporción de pasos del día con la que se sugiere «Todo» o «Casi»
 * (aprobado: 0,9 y 0,5; con al menos un paso y menos de la mitad, «Poco»).
 */
export const ADHERENCE_ALL_FROM = 0.9;
export const ADHERENCE_MOST_FROM = 0.5;

/** Pasos del protocolo que cuentan para el cumplimiento; el cofre es el premio. */
const PLAN_STEPS = ["exercise", "diet", "vitals", "emotional"] as const;

/** Solo trae los campos que de verdad se llenan; el resto queda en blanco. */
export interface StepsPrefill {
  adherence?: AdherenceLevel;
  exercised?: true;
}

/**
 * Lo que el cierre trae lleno a partir de los pasos hechos hoy. La persona puede
 * cambiarlo; se guarda lo que confirme. Decisión aprobada (AWA-247):
 * - Sin ningún paso del plan hecho, el plan queda en blanco.
 * - El ejercicio solo se marca «Sí» si el paso de ejercicio se hizo; nunca se
 *   presupone «No», tampoco en pausa o descanso.
 * Con el ejercicio en pausa o en descanso (`exerciseAvailable: false`) ese paso
 * no resta del cumplimiento.
 */
export function prefillFromSteps(
  done: readonly string[],
  exerciseAvailable = true,
): StepsPrefill {
  const exercised = done.includes("exercise");
  const steps = PLAN_STEPS.filter(
    (step) => step !== "exercise" || exerciseAvailable || exercised,
  );
  const doneCount = steps.filter((step) => done.includes(step)).length;
  const prefill: StepsPrefill = {};
  if (doneCount > 0) {
    const ratio = doneCount / steps.length;
    prefill.adherence =
      ratio >= ADHERENCE_ALL_FROM
        ? "all"
        : ratio >= ADHERENCE_MOST_FROM
          ? "most"
          : "little";
  }
  if (exercised) prefill.exercised = true;
  return prefill;
}

/** Orden visual de los campos: guía el desplazamiento al primer pendiente. */
export const FIELD_ORDER = [
  "sleepHours",
  "energy",
  "pain",
  "adherence",
  "exercised",
  "weightKg",
  "waistCm",
] as const;
export type CloseDayField = (typeof FIELD_ORDER)[number];

export interface SymptomSelection {
  symptoms: SymptomId[];
  /** "Ninguno" marcado explícitamente; equivale a `symptoms: []`. */
  none: boolean;
}

export interface CloseDayDraft extends SymptomSelection {
  sleepHours?: number;
  energy?: number;
  pain?: number;
  adherence?: AdherenceLevel;
  exercised?: boolean;
}

/** Medidas opcionales ya convertidas a métrico por las preferencias de unidades. */
export interface CloseDayMeasures {
  weightKg: number | null;
  waistCm: number | null;
  invalid: Partial<Record<"weightKg" | "waistCm", boolean>>;
}

export type CloseDayValidation =
  { ok: true; input: DailyCheckin } | { ok: false; errors: CloseDayField[] };

/** "Ninguno" limpia los síntomas; elegir un síntoma desmarca "Ninguno". */
export function toggleSymptom(
  current: SymptomSelection,
  choice: SymptomId | "none",
): SymptomSelection {
  if (choice === "none") return { symptoms: [], none: !current.none };
  const symptoms = current.symptoms.includes(choice)
    ? current.symptoms.filter((symptom) => symptom !== choice)
    : SYMPTOM_IDS.filter(
        (id) => id === choice || current.symptoms.includes(id),
      );
  return { symptoms, none: false };
}

export function isValidSleep(hours: number | undefined): hours is number {
  return (
    hours !== undefined &&
    Number.isFinite(hours) &&
    hours >= SLEEP_RANGE.min &&
    hours <= SLEEP_RANGE.max &&
    Number.isInteger(hours / SLEEP_RANGE.step)
  );
}

function inScale(
  value: number | undefined,
  min: number,
  max: number,
): value is number {
  return (
    value !== undefined &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

/** Valida el borrador y construye exactamente el payload vigente del check-in. */
export function validateCloseDay(
  draft: CloseDayDraft,
  measures: CloseDayMeasures,
): CloseDayValidation {
  const { sleepHours, energy, pain, adherence, exercised } = draft;
  const errors = FIELD_ORDER.filter((field) => {
    switch (field) {
      case "sleepHours":
        return !isValidSleep(sleepHours);
      case "energy":
        return !inScale(
          energy,
          ENERGY_LEVELS[0],
          ENERGY_LEVELS[ENERGY_LEVELS.length - 1],
        );
      case "pain":
        return !inScale(pain, PAIN_RANGE.min, PAIN_RANGE.max);
      case "adherence":
        return adherence === undefined || !(adherence in ADHERENCE_LEVELS);
      case "exercised":
        return exercised === undefined;
      default:
        return measures.invalid[field] === true;
    }
  });
  if (
    errors.length ||
    !isValidSleep(sleepHours) ||
    energy === undefined ||
    pain === undefined ||
    adherence === undefined ||
    exercised === undefined
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: {
      adherence: ADHERENCE_LEVELS[adherence],
      sleepHours,
      energy,
      pain,
      symptoms: draft.none ? [] : [...draft.symptoms],
      weightKg: measures.weightKg,
      waistCm: measures.waistCm,
      exercised,
    },
  };
}

/** Partes de una duración de sueño para mostrar "7 h 30 min". */
export function sleepParts(hours: number) {
  const totalMinutes = Math.round(hours * 60);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}
