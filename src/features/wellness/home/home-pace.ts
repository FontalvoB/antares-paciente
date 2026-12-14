import { patientObjective } from "./home-plan-goal";
import type { MotorDayView } from "./home-today";
import type { MotorPaceBlocker, MotorPaceCode, MotorPaceReview } from "./motor-pace-api";

export const PACE_LABEL: Record<MotorPaceCode, string> = {
  s: "Ritmo suave",
  m: "Ritmo moderado",
  max: "Ritmo intenso",
};

/** Los tres niveles del programa, del más flexible al más exigente. */
export const PACE_STEPS: readonly { code: MotorPaceCode; name: string; hint: string }[] = [
  { code: "s", name: "Suave", hint: "Recorte pequeño" },
  { code: "m", name: "Moderado", hint: "Recorte medio" },
  { code: "max", name: "Intenso", hint: "El máximo" },
];

export type PaceRule = { id: string; ok: boolean; text: string; params?: Record<string, number> };

/**
 * Las condiciones para acelerar, cada una con su estado. El motor devuelve todos
 * los bloqueos a la vez, así que lo que no aparece está cumplido.
 */
export function paceRules(review: MotorPaceReview): PaceRule[] {
  const blocked = (...codes: MotorPaceBlocker[]) => codes.some((code) => review.fasterBlockers.includes(code));
  const rules: PaceRule[] = [
    { id: "goal", ok: !blocked("goal", "no_target"), text: "Objetivo de bajar de peso o definir, con peso meta" },
    { id: "wait", ok: !blocked("too_early", "cooldown"), text: review.accelerationsUsed > 0
      ? "Dos semanas desde tu última aceleración" : "Al menos dos semanas en tu plan" },
    { id: "weight", ok: !blocked("weigh_in"), text: "Peso registrado en los últimos 7 días" },
    { id: "symptoms", ok: !blocked("symptoms"), text: "Sin hambre ni mareo en las últimas dos semanas" },
    { id: "screening", ok: !blocked("screening"), text: "Respuestas de salud sin alertas" },
    { id: "active", ok: !blocked("paused", "break", "maintain", "plan_ending"), text: "Plan activo, sin pausa ni semana de descanso" },
  ];
  if (review.faster) {
    rules.push({ id: "floor", ok: !blocked("floor"), text: "Por encima del mínimo de {floor} kcal al día",
      params: { floor: review.floorKcal } });
  }
  const left = Math.max(0, review.accelerationsLimit - review.accelerationsUsed);
  rules.push({ id: "limit", ok: !blocked("limit", "max_pace"), text: "Te quedan {left} de {limit} aceleraciones",
    params: { left, limit: review.accelerationsLimit } });
  return rules;
}

/** Cuánto del camino entre el peso de hoy y la meta se habría recorrido al terminar (0–1). */
export function goalShare(current: number, target: number, end: number) {
  return Math.min(1, Math.max(0, (current - end) / (current - target)));
}

/** Suma días a una fecha civil (YYYY-MM-DD) sin pasar por la zona horaria del dispositivo. */
export function addPlanDays(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Texto humano para cada bloqueo: qué pasa y qué puede hacer la persona.
 * Las fechas llegan ya formateadas.
 */
export function paceBlockerText(code: MotorPaceBlocker): string {
  switch (code) {
    case "goal": return "Acelerar es para quienes quieren bajar de peso o definir. Si tu meta cambió, actualízala en tu objetivo.";
    case "no_target": return "Tu objetivo no tiene un peso meta. Agrégalo para saber cuánto antes llegarías.";
    case "maintain": return "Ya estás cuidando lo que lograste. En mantenimiento no se acelera.";
    case "plan_ending": return "Tu programa termina hoy, así que no quedan días por acelerar.";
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

/** Peso de hoy y meta, los dos según el plan. Sin ambos no se dibuja el camino. */
export type PaceWeight = { current: number; target: number } | null;

/** El mismo origen que usa el motor para estimar: su último pesaje y la meta del objetivo. */
export function paceWeight(motor: MotorDayView, owner: string | null): PaceWeight {
  const target = patientObjective(motor, owner)?.targetWeightKg;
  if (motor.kind !== "ready" || !target) return null;
  const current = [...(motor.day.sync?.logs ?? [])].reverse().find((log) => log.weightKg)?.weightKg;
  return current ? { current, target } : null;
}
