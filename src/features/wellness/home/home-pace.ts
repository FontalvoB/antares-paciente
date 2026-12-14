import type { MotorPaceBlocker, MotorPaceCode, MotorPaceReview } from "./motor-pace-api";

export const PACE_LABEL: Record<MotorPaceCode, string> = {
  s: "Ritmo suave",
  m: "Ritmo moderado",
  max: "Ritmo intenso",
};

/** Bloqueos que ocultan la entrada: el plan no admite cambiar de ritmo ahora mismo. */
const HIDDEN: ReadonlySet<MotorPaceBlocker> = new Set(["goal", "no_target", "plan_ending", "maintain"]);
/** Bloqueos que se resuelven solos con el calendario: la entrada dice desde cuándo. */
const WAITING: ReadonlySet<MotorPaceBlocker> = new Set(["too_early", "cooldown", "break"]);

export type HomePaceEntry =
  | { kind: "hidden" }
  | { kind: "ready"; pace: MotorPaceCode }
  | { kind: "waiting"; pace: MotorPaceCode; date: string }
  | { kind: "blocked"; pace: MotorPaceCode; reason: MotorPaceBlocker }
  /** Ya va al ritmo más rápido o no quedan aceleraciones: solo puede volver al anterior. */
  | { kind: "settled"; pace: MotorPaceCode };

export function homePaceEntry(review: MotorPaceReview | undefined): HomePaceEntry {
  if (!review || review.fasterBlockers.some((code) => HIDDEN.has(code))) return { kind: "hidden" };
  const pace = review.current.pace;
  const blockers = review.fasterBlockers;
  if (blockers.length === 0 && review.faster) return { kind: "ready", pace };
  if (blockers.includes("max_pace") || blockers.includes("limit")) return { kind: "settled", pace };
  if (blockers.every((code) => WAITING.has(code)) && review.fasterAvailableDate) {
    return { kind: "waiting", pace, date: review.fasterAvailableDate };
  }
  return { kind: "blocked", pace, reason: blockers.find((code) => !WAITING.has(code)) ?? blockers[0] };
}

/**
 * Texto humano para cada bloqueo: qué pasa y qué puede hacer la persona.
 * Las fechas llegan ya formateadas.
 */
export function paceBlockerText(code: MotorPaceBlocker): string {
  switch (code) {
    case "too_early": return "Podrás acelerar desde el {date}. Las primeras dos semanas son para que tu cuerpo se adapte.";
    case "cooldown": return "Podrás volver a acelerar desde el {date}. Cada cambio necesita dos semanas para mostrar resultados.";
    case "break": return "Esta semana tu plan descansa a propósito. Podrás acelerar desde el {date}.";
    case "limit": return "Ya usaste las {limit} aceleraciones de este plan.";
    case "max_pace": return "Ya vas al ritmo más rápido del programa.";
    case "symptoms": return "Registraste hambre o mareo en las últimas dos semanas. Por tu bienestar, mantén tu ritmo y coméntalo con tu equipo de salud.";
    case "weigh_in": return "Registra tu peso de esta semana para calcular el cambio con datos reales.";
    case "screening": return "Tus respuestas de salud piden acompañamiento profesional antes de acelerar.";
    case "paused": return "Hoy tu plan está en pausa por seguridad. Podrás acelerar cuando se reanude.";
    case "floor": return "Con un ritmo más rápido comerías menos de lo seguro para ti. Tu ritmo actual es el adecuado.";
    case "no_effect": return "Acelerar no cambiaría tu plan en este momento.";
    default: return "Acelerar no está disponible para tu plan en este momento.";
  }
}

/** Fecha civil del plan (YYYY-MM-DD) sin desplazarla por la zona horaria del dispositivo. */
export function formatPlanDate(value: string, lang: string, withYear = false) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-CO", {
    day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
