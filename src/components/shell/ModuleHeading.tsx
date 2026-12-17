import type { ReactNode } from "react";
import { IonIcon } from "@ionic/react";
import {
  barbellOutline,
  calendarOutline,
  callOutline,
  clipboardOutline,
  compassOutline,
  flagOutline,
  heartOutline,
  leafOutline,
  listOutline,
  lockClosedOutline,
  medicalOutline,
  moonOutline,
  notificationsOutline,
  peopleOutline,
  personCircleOutline,
  pulseOutline,
  restaurantOutline,
  scaleOutline,
  speedometerOutline,
  starOutline,
  watchOutline,
} from "ionicons/icons";
import "./module-heading.css";

type Accent = "iris" | "mint" | "sky" | "aqua" | "rose" | "amber" | "lilac";

/**
 * Icono y acento de cada módulo en su encabezado. Es la fuente única del
 * icono: Inicio (pasos de «Tu plan de hoy», el menú «Más», los accesos) lo
 * toma de aquí, y si Inicio no lo muestra es el que usa el propio módulo. El
 * acento es la familia de tinte que el módulo tiene en Explora.
 */
export const MODULE_MARKS = {
  nutrition: { icon: restaurantOutline, accent: "mint" },
  exercise: { icon: barbellOutline, accent: "iris" },
  protocol: { icon: listOutline, accent: "aqua" },
  medications: { icon: medicalOutline, accent: "sky" },
  vitals: { icon: watchOutline, accent: "sky" },
  plan: { icon: heartOutline, accent: "rose" },
  community: { icon: peopleOutline, accent: "lilac" },
  symptoms: { icon: pulseOutline, accent: "rose" },
  supplements: { icon: leafOutline, accent: "lilac" },
  weight: { icon: scaleOutline, accent: "amber" },
  pace: { icon: speedometerOutline, accent: "amber" },
  emergency: { icon: callOutline, accent: "rose" },
  year: { icon: calendarOutline, accent: "iris" },
  explore: { icon: compassOutline, accent: "iris" },
  profile: { icon: personCircleOutline, accent: "iris" },
  "close-day": { icon: moonOutline, accent: "lilac" },
  goal: { icon: flagOutline, accent: "amber" },
  notifications: { icon: notificationsOutline, accent: "iris" },
  privacy: { icon: lockClosedOutline, accent: "iris" },
  assessments: { icon: clipboardOutline, accent: "iris" },
  points: { icon: starOutline, accent: "iris" },
} as const satisfies Record<string, { icon: string; accent: Accent }>;

export type ModuleMarkId = keyof typeof MODULE_MARKS;

/**
 * Marca perlada del módulo (la forma nació en Signos vitales). Es decorativa:
 * `aria-hidden`, porque el título ya dice el nombre del módulo.
 */
export function ModuleMark({ module }: { module: ModuleMarkId }) {
  const { icon, accent } = MODULE_MARKS[module];
  return (
    <span className="ui-module-mark" data-module={module} data-accent={accent} aria-hidden="true">
      <IonIcon icon={icon} />
    </span>
  );
}

/**
 * Contenido de un `h1`/`h2` de módulo: marca + título. Va dentro del encabezado
 * que ya tiene cada pantalla, así que su id, ref, foco y nombre accesible no
 * cambian. Con texto grande el título se parte en líneas junto a la marca.
 */
export function ModuleHeading({ module, children }: { module: ModuleMarkId; children: ReactNode }) {
  return (
    <span className="ui-module-heading">
      <ModuleMark module={module} />
      <span className="ui-module-heading-text">{children}</span>
    </span>
  );
}
