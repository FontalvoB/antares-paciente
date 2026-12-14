import type { MotorPaceBlocker, MotorPaceCode } from "./motor-pace-api";

export const PACE_LABEL: Record<MotorPaceCode, string> = {
  s: "Ritmo suave",
  m: "Ritmo moderado",
  max: "Ritmo intenso",
};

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
