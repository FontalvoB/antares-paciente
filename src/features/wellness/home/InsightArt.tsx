import symptomsArt from "../../../assets/quick-access/quick-symptoms.webp";
import supplementsArt from "../../../assets/quick-access/quick-supplements.webp";
import heartArt from "../../../assets/explore/heart.webp";
import capsuleArt from "../../../assets/explore/medications.webp";
import teamArt from "../../../assets/profile-plan/assessments.webp";
import calendarArt from "../../../assets/profile-plan/year.webp";
import goalArt from "../../../assets/profile-plan/goal.webp";
import chestArt from "../../../assets/modules/step-chest.webp";
import chestOpenArt from "../../../assets/modules/step-chest-open.webp";
import clockArt from "../../../assets/quick-access/quick-pace.webp";
import "./home-insights.css";

/** Ilustraciones 3D que ya usa la app, por lo que muestran. Las vistas de Síntomas y Suplementos comparten estas. */
const ART = {
  symptoms: symptomsArt, supplements: supplementsArt, heart: heartArt, capsule: capsuleArt, team: teamArt,
  calendar: calendarArt, goal: goalArt, chest: chestArt, chestOpen: chestOpenArt, clock: clockArt,
} as const;
export type InsightArtName = keyof typeof ART;

const SIZE = { sm: 22, md: 36, lg: 56, xl: 80 } as const;

/** Decorativa: el texto de al lado dice lo mismo, así que va sin alt. */
export function InsightArt({ name, size = "md", dim = false }: { name: InsightArtName; size?: keyof typeof SIZE; dim?: boolean }) {
  const px = SIZE[size];
  return <img className="ins-art" data-size={size} data-dim={dim || undefined} src={ART[name]} alt="" width={px} height={px}
    decoding="async" draggable={false} aria-hidden="true" />;
}

/** Título de sección con su ilustración. */
export function InsightHeading({ id, art, children, aside }: { id: string; art: InsightArtName; children: string; aside?: string }) {
  return (
    <div className="ins-heading">
      <InsightArt name={art} size="md" />
      <h2 id={id} className="ins-title">{children}</h2>
      {aside && <span className="ins-aside">{aside}</span>}
    </div>
  );
}
