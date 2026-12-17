import { IonIcon } from "@ionic/react";
import { calendarClearOutline, chatbubbleEllipsesOutline, checkmarkDoneOutline, flameOutline, timeOutline } from "ionicons/icons";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";
import "./home-insights.css";

/**
 * Decoración de secciones DENTRO de un módulo (Síntomas, Suplementos). Regla de
 * dirección (17-12-2026): los objetos 3D perlados son solo para ENTRAR a un
 * módulo; aquí van ionicons del set de marcas, con la misma forma perlada que
 * ModuleMark. Si el icono es de un módulo, sale de MODULE_MARKS.
 */
const ART = {
  symptoms: MODULE_MARKS.symptoms,
  supplements: MODULE_MARKS.supplements,
  capsule: MODULE_MARKS.medications,
  team: { icon: chatbubbleEllipsesOutline, accent: "iris" },
  // calendarOutline es la marca de Año 365; la semana usa el calendario en blanco.
  calendar: { icon: calendarClearOutline, accent: "iris" },
  done: { icon: checkmarkDoneOutline, accent: "mint" },
  streak: { icon: flameOutline, accent: "amber" },
  clock: { icon: timeOutline, accent: "aqua" },
} as const satisfies Record<string, { icon: string; accent: string }>;
export type InsightArtName = keyof typeof ART;

type ArtSize = "sm" | "md" | "lg" | "xl";

/**
 * Ionicon con la forma perlada de ModuleMark, para decorar DENTRO de un módulo.
 * Decorativa: el texto de al lado dice lo mismo, así que va oculta a lectores.
 */
export function PearlArt({ icon, accent, size = "md", dim = false, className, ...data }: {
  icon: string; accent: string; size?: ArtSize; dim?: boolean; className?: string;
} & { [key: `data-${string}`]: string }) {
  return (
    <span className={`ui-module-mark ins-art${className ? ` ${className}` : ""}`} data-accent={accent}
      data-size={size} data-dim={dim || undefined} aria-hidden="true" {...data}>
      <IonIcon icon={icon} />
    </span>
  );
}

export function InsightArt({ name, size = "md", dim = false, className }: {
  name: InsightArtName; size?: ArtSize; dim?: boolean; className?: string;
}) {
  return <PearlArt {...ART[name]} size={size} dim={dim} className={className} data-insight={name} />;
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
