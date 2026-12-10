import pearl from "../../assets/home-v2/pearl-home.webp";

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

/** Burbuja compartida con Inicio, sin rostro. Las capas externas leen la salida de voz. */
export function VitaVoiceBubble({ compact = false }: { compact?: boolean }) {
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
        <span className="vc-burbuja-body">
          <img src={pearl} alt="" width={318} height={360} draggable={false} />
        </span>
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
