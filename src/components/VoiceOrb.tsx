import { useCallback } from "react";
import { PerlaOrb } from "./brand/PerlaOrb";
import type { PerlaState } from "./brand/PerlaOrb";

export type VoicePhase =
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "muted"
  | "unavailable";

interface VoiceOrbProps {
  phase: VoicePhase;
  active: boolean;
  getInputVolume?: () => number;
  getOutputVolume?: () => number;
}

const STATE: Record<VoicePhase, PerlaState> = {
  connecting: "connecting",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
  muted: "muted",
  unavailable: "muted",
};

/**
 * Presencia de Vita en la llamada: la orbe perla-iris reacciona a la fase
 * (escucha, piensa, habla) y al volumen real de cada lado de la conversación.
 * Sustituye al orbe WebGL azul heredado de CoppAddresd.
 */
export function VoiceOrb({
  phase,
  active,
  getInputVolume,
  getOutputVolume,
}: VoiceOrbProps) {
  // Solo se lee el volumen del lado que tiene el turno; el resto, silencio.
  const level = useCallback(() => {
    if (phase === "listening") return getInputVolume?.() ?? 0;
    if (phase === "speaking") return getOutputVolume?.() ?? 0;
    return 0;
  }, [phase, getInputVolume, getOutputVolume]);

  if (!active) return null;
  return (
    <PerlaOrb
      className="voice-orb-visual"
      size="xl"
      expressive
      state={STATE[phase]}
      level={level}
    />
  );
}
