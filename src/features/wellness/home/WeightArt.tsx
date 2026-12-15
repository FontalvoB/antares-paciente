import scaleArt from "../../../assets/quick-access/quick-weight.webp";
import paceArt from "../../../assets/quick-access/quick-pace.webp";
import goalArt from "../../../assets/profile-plan/goal.webp";
import calendarArt from "../../../assets/profile-plan/year.webp";
import vitalsArt from "../../../assets/profile-plan/vitals.webp";
import assessmentsArt from "../../../assets/profile-plan/assessments.webp";
import chestArt from "../../../assets/modules/step-chest.webp";
import chestOpenArt from "../../../assets/modules/step-chest-open.webp";

/** Las ilustraciones 3D que ya usa la app (atajos de Inicio, Perfil y cofres de constancia), por lo que muestran. */
export const WEIGHT_ART = {
  scale: scaleArt, pace: paceArt, goal: goalArt, calendar: calendarArt, vitals: vitalsArt, team: assessmentsArt,
  chest: chestArt, chestOpen: chestOpenArt,
} as const;
export type WeightArtName = keyof typeof WEIGHT_ART;

const SIZE = { sm: 22, md: 36, lg: 56, xl: 80 } as const;

/** Ilustración decorativa (el texto de al lado dice lo mismo): sin alt, sin arrastre. */
export function WeightArt({ name, size = "md", dim = false }: { name: WeightArtName; size?: keyof typeof SIZE; dim?: boolean }) {
  const px = SIZE[size];
  return (
    <img className="hm2-wt-art" data-size={size} data-dim={dim || undefined} src={WEIGHT_ART[name]} alt=""
      width={px} height={px} decoding="async" draggable={false} aria-hidden="true" />
  );
}
