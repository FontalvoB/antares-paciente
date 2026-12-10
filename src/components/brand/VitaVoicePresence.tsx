import pearl from "../../assets/home-v2/pearl-home.webp";
import { VitaPearl, type VitaPearlExpression } from "./vita-pearl/VitaPearl";
import type { VoicePhase } from "../VoiceOrb";

/** Luces de la escena, separadas de los controles y de su zona táctil. */
export function VitaVoiceAtmosphere() {
  return (
    <div className="vc-atmosphere" aria-hidden="true">
      <div className="vc-night-field" />
      <div className="vc-current vc-current-iris" />
      <div className="vc-current vc-current-aqua" />
      <div className="vc-orbit-field" />
      <div className="vc-veil" />
    </div>
  );
}

const PHASE_EXPRESSION: Record<VoicePhase, VitaPearlExpression> = {
  connecting: "connecting",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
  muted: "muted",
  unavailable: "muted",
};

/** Fase real de la llamada → expresión de la Perla. */
function voicePhaseExpression(phase: VoicePhase): VitaPearlExpression {
  return PHASE_EXPRESSION[phase];
}

function BubbleBody() {
  return (
    <span className="vc-burbuja-body">
      <img src={pearl} alt="" width={318} height={360} draggable={false} />
    </span>
  );
}

/**
 * Burbuja compartida con Inicio. A pantalla completa es la Perla Viva, que
 * sigue la fase real y solo lee la voz del turno en curso; la versión compacta
 * (píldora minimizada) queda estática y ligera. Las capas externas leen la
 * salida de voz por `--vita-voice-energy`.
 */
export function VitaVoiceBubble({
  compact = false,
  phase = "connecting",
  muted = false,
  reducedMotion = false,
  readInputLevel,
  readOutputLevel,
  claimGreeting,
}: {
  compact?: boolean;
  phase?: VoicePhase;
  muted?: boolean;
  reducedMotion?: boolean;
  readInputLevel?: () => number;
  readOutputLevel?: () => number;
  /** Saludo breve al abrir la llamada: quien la monta lo concede una vez por llamada. */
  claimGreeting?: () => boolean;
}) {
  const expression = voicePhaseExpression(muted && phase === "listening" ? "muted" : phase);
  return (
    <span className={`vc-burbuja${compact ? " vc-burbuja-compact" : ""}`} aria-hidden="true">
      {!compact && (
        <>
          <span className="vc-burbuja-ring vc-burbuja-ring-one" />
          <span className="vc-burbuja-ring vc-burbuja-ring-two" />
          <span className="vc-burbuja-ring vc-burbuja-ring-three" />
        </>
      )}
      <span className="vc-burbuja-movement">
        {compact ? <BubbleBody /> : (
          <VitaPearl
            variant="voice"
            expression={expression}
            reducedMotion={reducedMotion}
            // La escena se vuelve noche mientras Vita habla.
            tone={phase === "speaking" ? "dark" : "light"}
            readInputLevel={muted ? undefined : readInputLevel}
            readOutputLevel={readOutputLevel}
            claimGreeting={claimGreeting}
            fallback={<BubbleBody />}
          />
        )}
      </span>
    </span>
  );
}

export function VitaVoiceCadence() {
  return (
    <span className="vc-voice-cadence" aria-hidden="true">
      <i /><i /><i /><i /><i />
    </span>
  );
}
