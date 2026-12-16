import { patientObjective } from "./home-plan-goal";
import type { MotorDayView } from "./home-today";
import type { MotorPaceBlocker, MotorPaceCode, MotorPaceReview } from "./motor-pace-api";

export const PACE_LABEL: Record<MotorPaceCode, string> = {
  s: "Ritmo suave",
  m: "Ritmo moderado",
  max: "Ritmo intenso",
};

/**
 * Los tres niveles del programa, del más flexible al más exigente. El nombre es el
 * mismo de PACE_LABEL («Ritmo intenso»): «Intenso» solo ya es la intensidad de un
 * síntoma y en inglés se lee «Severe».
 */
export const PACE_STEPS: readonly { code: MotorPaceCode; name: string; hint: string }[] = [
  { code: "s", name: PACE_LABEL.s, hint: "Recorte pequeño" },
  { code: "m", name: PACE_LABEL.m, hint: "Recorte medio" },
  { code: "max", name: PACE_LABEL.max, hint: "El máximo" },
];

/** Posición del ritmo en la escalera: 0 suave, 1 moderado, 2 intenso. */
export function paceStep(code: MotorPaceCode) {
  return PACE_STEPS.findIndex((step) => step.code === code);
}

/** Bloqueos que la persona no puede resolver hoy desde la app: no tiene sentido pedirle otra acción. */
const FINAL_BLOCKERS: readonly MotorPaceBlocker[] = ["limit", "max_pace", "maintain", "plan_ending", "floor", "no_effect"];
/** Bloqueos que solo se resuelven esperando a la fecha que da el motor. */
const WAIT_BLOCKERS: readonly MotorPaceBlocker[] = ["too_early", "cooldown", "break"];

/** AWA-251: el límite cuenta las aceleraciones de una ventana móvil (backend nuevo). */
export function paceLimitWindowed(review: Pick<MotorPaceReview, "accelerationsWindowDays">) {
  return review.accelerationsWindowDays !== undefined;
}

/**
 * AWA-251: con ventana móvil y fecha, «limit» se resuelve esperando a que se libere un cupo.
 * Sin fecha (se liberaría después del plan) o con un backend anterior sigue siendo final.
 */
export function paceLimitWaits(review: Pick<MotorPaceReview, "accelerationsWindowDays" | "fasterAvailableDate" | "fasterBlockers">) {
  return paceLimitWindowed(review) && Boolean(review.fasterAvailableDate) && review.fasterBlockers.includes("limit");
}

function isFinalBlocker(code: MotorPaceBlocker, limitWaits: boolean) {
  return FINAL_BLOCKERS.includes(code) && !(code === "limit" && limitWaits);
}

function isWaitBlocker(code: MotorPaceBlocker, limitWaits: boolean) {
  return WAIT_BLOCKERS.includes(code) || (code === "limit" && limitWaits);
}

/**
 * La acción que acerca a la persona a poder acelerar, si existe. Se busca en todos
 * los bloqueos, no solo en el primero: con síntomas y sin pesaje, registrar el peso
 * sigue siendo un paso pendiente.
 */
export function paceBlockerAction(blockers: readonly MotorPaceBlocker[], limitWaits = false): "goal" | "weigh_in" | null {
  if (blockers.includes("goal") || blockers.includes("no_target")) return "goal";
  if (blockers.some((code) => isFinalBlocker(code, limitWaits))) return null;
  return blockers.includes("weigh_in") ? "weigh_in" : null;
}

/** Qué pasa al tocar un nivel de la escalera. Nunca cambia el ritmo: solo explica y lleva al paso correcto. */
export type PaceLevelInfo =
  | { kind: "now"; code: MotorPaceCode }
  | {
    kind: "up" | "down";
    code: MotorPaceCode;
    /** El nivel al que de verdad se puede pasar mañana (siempre uno solo). */
    step: MotorPaceCode | null;
    /** Se tocó un nivel a dos pasos: se sube o se baja de uno en uno. */
    skipped: boolean;
    blockers: MotorPaceBlocker[];
    /** Bloqueo que no se resuelve con una acción (meta, límite, mantenimiento…). */
    final: MotorPaceBlocker | null;
    /** Condiciones pendientes para subir (vacío al bajar o con un bloqueo final). */
    pending: PaceRule[];
  };

export function paceLevelInfo(review: MotorPaceReview, code: MotorPaceCode): PaceLevelInfo {
  const from = paceStep(review.current.pace);
  const to = paceStep(code);
  if (to === from) return { kind: "now", code };
  const up = to > from;
  const option = up ? review.faster : review.slower;
  const blockers = up ? review.fasterBlockers : review.slowerBlockers;
  const limitWaits = up && paceLimitWaits(review);
  const final = blockers.find((blocker) => blocker === "goal" || blocker === "no_target")
    ?? blockers.find((blocker) => isFinalBlocker(blocker, limitWaits) || (!up && blocker === "min_pace"))
    ?? (option ? null : up ? "max_pace" : "min_pace");
  return {
    kind: up ? "up" : "down",
    code,
    step: option?.pace ?? null,
    skipped: Math.abs(to - from) > 1,
    blockers,
    final,
    pending: up && !final ? paceRules(review).filter((rule) => !rule.ok) : [],
  };
}

/**
 * Lo que se lee bajo el siguiente nivel cuando todavía no se puede subir:
 * la fecha si solo falta esperar, o cuántas condiciones faltan.
 */
export function paceLadderNote(review: MotorPaceReview, lang: string): { text: string; params?: Record<string, string> } | null {
  const blockers = review.fasterBlockers;
  if (!review.faster || blockers.length === 0) return null;
  const limitWaits = paceLimitWaits(review);
  if (blockers.some((code) => code === "goal" || code === "no_target" || isFinalBlocker(code, limitWaits))) {
    return { text: "No disponible" };
  }
  if (review.fasterAvailableDate && blockers.every((code) => isWaitBlocker(code, limitWaits))) {
    return { text: "Desde el {date}", params: { date: formatPlanDate(review.fasterAvailableDate, lang).replace(/\.$/, "") } };
  }
  const pending = paceRules(review).filter((rule) => !rule.ok).length;
  return pending === 1 ? { text: "Falta 1 condición" } : { text: "Faltan {count} condiciones", params: { count: String(pending) } };
}

export type PaceRule = { id: string; ok: boolean; text: string; params?: Record<string, number> };

/**
 * Las condiciones para acelerar, cada una con su estado. El motor devuelve todos
 * los bloqueos a la vez, así que lo que no aparece está cumplido. Textos cortos:
 * se leen como fichas con ícono.
 */
export function paceRules(review: MotorPaceReview): PaceRule[] {
  const blocked = (...codes: MotorPaceBlocker[]) => codes.some((code) => review.fasterBlockers.includes(code));
  const rules: PaceRule[] = [
    { id: "goal", ok: !blocked("goal", "no_target"), text: "Objetivo con peso meta" },
    { id: "wait", ok: !blocked("too_early", "cooldown"), text: review.accelerationsUsed > 0
      ? "2 semanas desde tu último cambio" : "2 semanas en tu plan" },
    { id: "weight", ok: !blocked("weigh_in"), text: "Peso de los últimos 7 días" },
    { id: "symptoms", ok: !blocked("symptoms"), text: "Sin hambre ni mareo en 2 semanas" },
    { id: "screening", ok: !blocked("screening"), text: "Salud sin alertas" },
    { id: "active", ok: !blocked("paused", "break", "maintain", "plan_ending"), text: "Plan activo, sin pausa" },
  ];
  if (review.faster) {
    rules.push({ id: "floor", ok: !blocked("floor"), text: "Sobre el mínimo de {floor} kcal",
      params: { floor: review.floorKcal } });
  }
  const left = Math.max(0, review.accelerationsLimit - review.accelerationsUsed);
  rules.push({ id: "limit", ok: !blocked("limit", "max_pace"), text: paceLimitWindowed(review)
    ? "Te quedan {left} de {limit} aceleraciones en 6 meses" : "Te quedan {left} de {limit} aceleraciones",
    params: { left, limit: review.accelerationsLimit } });
  return rules;
}

export type PaceStatusTone = "ready" | "wait" | "care" | "info" | "done";

/**
 * Titular corto del estado de hoy: qué pasa, en una frase y un dato.
 * El detalle completo vive en la hoja de cada nivel.
 */
export function paceStatus(review: MotorPaceReview, canSpeedUp: boolean, daysLeft: number, lang = "es"):
  { tone: PaceStatusTone; title: string; line: string; params?: Record<string, string> } {
  if (canSpeedUp && review.faster) {
    const sooner = review.faster.goalDay !== null && (review.current.goalDay === null || review.faster.goalDay < review.current.goalDay);
    return { tone: "ready", title: "Puedes subir de nivel",
      line: sooner ? "Desde mañana llegarías antes a tu meta." : "Desde mañana avanzarías más hacia tu meta." };
  }
  const blocker = review.fasterBlockers[0];
  const days = daysLeft === 1 ? "Falta 1 día" : "Faltan {count} días";
  switch (blocker) {
    case "too_early": return daysLeft > 0
      ? { tone: "wait", title: days, line: "Las dos primeras semanas son para que tu cuerpo se adapte.", params: { count: String(daysLeft) } }
      : { tone: "wait", title: "Aún es pronto", line: "Las dos primeras semanas son para que tu cuerpo se adapte." };
    case "cooldown": return daysLeft > 0
      ? { tone: "wait", title: days, line: "Cada cambio necesita dos semanas para notarse.", params: { count: String(daysLeft) } }
      : { tone: "wait", title: "Aún es pronto", line: "Cada cambio necesita dos semanas para notarse." };
    case "break": return { tone: "wait", title: "Semana de descanso", line: "Tu plan descansa a propósito esta semana." };
    case "symptoms": return { tone: "care", title: "Mantén tu ritmo por ahora", line: "Registraste hambre o mareo hace poco." };
    case "weigh_in": return { tone: "info", title: "Falta tu peso de la semana", line: "Con él calculamos el cambio con datos reales." };
    case "goal": return { tone: "info", title: "Acelerar no aplica a tu objetivo", line: "Es para quienes quieren bajar de peso o definir." };
    case "no_target": return { tone: "info", title: "Falta tu peso meta", line: "Agrégalo para saber cuánto antes llegarías." };
    case "max_pace": return { tone: "info", title: "Ya vas al máximo", line: "Estás en el ritmo más intenso del programa." };
    case "limit": return !paceLimitWindowed(review)
      ? { tone: "info", title: "Usaste tus aceleraciones", line: "Puedes seguir a este ritmo o bajarlo cuando quieras." }
      : paceLimitWaits(review)
        ? { tone: "wait", title: "Usaste tus {limit} aceleraciones de los últimos 6 meses",
          line: "Podrás volver a acelerar desde el {date}. Bajar el ritmo sigue disponible cuando quieras.",
          params: { limit: String(review.accelerationsLimit),
            date: formatPlanDate(review.fasterAvailableDate!, lang).replace(/\.$/, "") } }
        : { tone: "info", title: "Usaste tus {limit} aceleraciones de los últimos 6 meses",
          line: "No se libera otra antes de que termine tu plan. Puedes seguir a este ritmo o bajarlo cuando quieras.",
          params: { limit: String(review.accelerationsLimit) } };
    case "screening": return { tone: "care", title: "Primero, tu equipo de salud", line: "Tus respuestas de salud piden acompañamiento." };
    case "paused": return { tone: "care", title: "Tu plan está en pausa", line: "Podrás subir cuando se reanude." };
    case "maintain": return { tone: "info", title: "Estás en mantenimiento", line: "Ahora tu plan cuida lo que lograste." };
    case "plan_ending": return { tone: "info", title: "Tu programa termina hoy", line: "Ya no quedan días por acelerar." };
    case "floor": return { tone: "care", title: "Tu ritmo es el adecuado", line: "Más rápido comerías menos de lo seguro para ti." };
    case "no_effect": return { tone: "info", title: "Sin cambios por ahora", line: "Acelerar no cambiaría tu plan hoy." };
    default: return { tone: "info", title: "Tu ritmo de hoy", line: "Acelerar no está disponible en este momento." };
  }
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
export function paceBlockerText(code: MotorPaceBlocker, windowed = false): string {
  // AWA-251: con ventana móvil el límite cuenta los últimos 6 meses (sin fecha: no se libera antes del fin).
  if (code === "limit" && windowed) {
    return "Ya usaste las {limit} aceleraciones de los últimos 6 meses y no se libera otra antes de que termine tu plan.";
  }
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

/** Por qué no se puede bajar el ritmo (el motor casi nunca lo impide). */
export function paceSlowerBlockerText(code: MotorPaceBlocker): string {
  switch (code) {
    case "min_pace": return "Ya vas al ritmo más suave del programa.";
    case "maintain": return "Ya estás cuidando lo que lograste. En mantenimiento tu plan no cambia de ritmo.";
    case "plan_ending": return "Tu programa termina hoy, así que no quedan días por cambiar.";
    default: return "Bajar el ritmo no está disponible para tu plan en este momento.";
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
