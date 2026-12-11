/**
 * Estado visible del agente en el panel de Vita (lane N · experiencia de IA).
 *
 * Función pura: traduce el estado real de la conversación y de la voz a un
 * único estado legible. No inventa estados: cada uno sale de una señal que ya
 * existe (`voiceOpen`, `pending`, `thinking`, el tipo del último fallo).
 *
 * - `voice`: hay una llamada de voz abierta (la etiqueta viene de la llamada).
 * - `thinking`: turno enviado, aún sin primer fragmento.
 * - `writing`: llegan fragmentos de la respuesta.
 * - `offline` / `error`: el último turno falló (sin red o servicio).
 * - `ready`: lista para escuchar.
 */
import type { VitaFailureKind } from "./useVitaConversation";

export type VitaAgentState =
  "voice" | "thinking" | "writing" | "offline" | "error" | "ready";

export interface VitaAgentSignals {
  voiceOpen: boolean;
  pending: boolean;
  thinking: boolean;
  failure: VitaFailureKind | null;
}

export function vitaAgentState({
  voiceOpen,
  pending,
  thinking,
  failure,
}: VitaAgentSignals): VitaAgentState {
  if (voiceOpen) return "voice";
  if (pending) return thinking ? "thinking" : "writing";
  if (failure === "offline") return "offline";
  if (failure === "service") return "error";
  return "ready";
}

/** Clave i18n (español) de la línea de estado de la cabecera. */
export const VITA_AGENT_STATE_LABEL: Record<
  Exclude<VitaAgentState, "voice">,
  string
> = {
  thinking: "Pensando…",
  writing: "Escribiendo…",
  offline: "Sin conexión",
  error: "No disponible ahora",
  ready: "Disponible · {modulo}",
};

interface TimedMessage {
  role: "user" | "bot";
  at: string;
}

/** Ventana en la que mensajes seguidos del mismo autor comparten una sola hora. */
export const VITA_TIME_GROUP_MS = 5 * 60 * 1000;

/**
 * La hora se pinta solo al cerrar un grupo: el último mensaje seguido del
 * mismo autor dentro de 5 minutos. Menos ruido, misma información.
 */
export function showTimeAt(
  messages: readonly TimedMessage[],
  index: number,
): boolean {
  const current = messages[index];
  const next = messages[index + 1];
  if (!current) return false;
  if (!next) return true;
  if (next.role !== current.role) return true;
  return Date.parse(next.at) - Date.parse(current.at) > VITA_TIME_GROUP_MS;
}
