import type { VoicePhase } from "../../VoiceOrb";
import type { VitaPearlExpression } from "./pearl-model";

const PHASE_EXPRESSION: Record<VoicePhase, VitaPearlExpression> = {
  connecting: "connecting",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
  muted: "muted",
  unavailable: "muted",
};

/**
 * Fase real de la llamada → expresión de la Perla. Compartido por la llamada
 * a pantalla completa y por Inicio con la llamada minimizada (AWA-216).
 * Micrófono silenciado sin turno de Vita = `muted`.
 */
export function voicePhaseExpression(phase: VoicePhase, muted = false): VitaPearlExpression {
  return PHASE_EXPRESSION[muted && phase === "listening" ? "muted" : phase];
}
