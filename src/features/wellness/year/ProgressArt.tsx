import adherenceArt from "../../../assets/profile-plan/assessments.webp";
import weightArt from "../../../assets/quick-access/quick-weight.webp";
import waistArt from "../../../assets/modules/progress-waist.webp";
import streakArt from "../../../assets/modules/step-chest.webp";

/** Ilustraciones 3D de la app para cada dato de progreso: las mismas de Inicio y Perfil, más la cinta de cintura. */
const ART = { adherence: adherenceArt, weight: weightArt, waist: waistArt, streak: streakArt } as const;
export type ProgressArtName = keyof typeof ART;

/** Decorativa: el texto de al lado dice lo mismo. */
export function ProgressArt({ name, size = 32 }: { name: ProgressArtName; size?: number }) {
  return (
    <img className="wy-art" src={ART[name]} alt="" width={size} height={size}
      decoding="async" draggable={false} aria-hidden="true" />
  );
}
