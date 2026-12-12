/**
 * Imágenes de Ejercicio: arte del tipo de sesión y demos de 2 cuadros por
 * código del catálogo (`src/assets/exercises/<codigo>-a.webp` y `-b.webp`).
 * Sin par de demos, el ejercicio usa el arte de su tipo de sesión.
 */
import cardioArt from "../../../assets/modules/exercise-cardio.webp";
import mobilityArt from "../../../assets/modules/exercise-mobility.webp";
import strengthArt from "../../../assets/modules/exercise-strength.webp";
import { DAY_NAMES, DAY_TYPES, POOL } from "./exercise-catalog";

export type SessionKind = "cardio" | "strength" | "mobility";

const DEMOS = import.meta.glob("../../../assets/exercises/*.webp", {
  eager: true,
  import: "default",
}) as Record<string, string>;

function demoFrame(id: string, frame: "a" | "b"): string | undefined {
  return DEMOS[`../../../assets/exercises/${id}-${frame}.webp`];
}

/** Par de cuadros de la demo; `null` si falta alguno. */
export function exerciseDemo(id: string): { a: string; b: string } | null {
  const a = demoFrame(id, "a");
  const b = demoFrame(id, "b");
  return a && b ? { a, b } : null;
}

const KIND_BY_LETTER: Record<string, SessionKind> = {
  C: "cardio", K: "cardio", H: "cardio",
  F: "strength", P: "strength", L: "strength", J: "strength",
  M: "mobility", R: "mobility",
};

const ART: Record<SessionKind, string> = {
  cardio: cardioArt,
  strength: strengthArt,
  mobility: mobilityArt,
};

/**
 * Letra del patrón (C, F, M…) del tipo de sesión. El Motor puede enviar la
 * letra o un nombre: si no es una letra conocida, se busca por el nombre.
 */
export function patternLetter(type: string, nameEs?: string): string | undefined {
  const upper = type.trim().toUpperCase();
  if (DAY_TYPES[upper]) return upper;
  const name = (nameEs ?? type).trim().toLowerCase();
  return Object.entries(DAY_NAMES).find(([, [es, en]]) =>
    es.toLowerCase() === name || en.toLowerCase() === name)?.[0];
}

export function sessionKind(letter: string | undefined): SessionKind {
  return (letter && KIND_BY_LETTER[letter]) || "cardio";
}

export function sessionArt(kind: SessionKind): string {
  return ART[kind];
}

/** Tipo de un ejercicio por su grupo del catálogo (para el arte de respaldo). */
export function exerciseKind(id: string): SessionKind {
  const slot = Object.entries(POOL).find(([, ids]) => ids.includes(id))?.[0];
  if (!slot) return "cardio";
  if (["push", "pull", "legs", "core"].includes(slot)) return "strength";
  if (["mob", "str", "bal", "breath"].includes(slot)) return "mobility";
  return "cardio";
}
