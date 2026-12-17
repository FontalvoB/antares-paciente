import { IonButton, IonIcon } from "@ionic/react";
import {
  calendarOutline, checkmark, chevronForward, compassOutline, fitnessOutline, gridOutline,
  heartOutline, listOutline, moonOutline, restaurantOutline, walkOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import { HomeActionSheet, type HomeActionSheetState } from "./HomeActionSheet";
import type { RefObject } from "react";
import { useCompassVisibility, type homeCompassAction } from "./home-compass";
import "./home-compass.css";

const ICON = { rest: compassOutline, next: compassOutline, close: moonOutline, done: checkmark };

type CompassAction = ReturnType<typeof homeCompassAction>;

/** Botón «Siguiente paso · n de m / Paso»: lo comparten Brújula y la tarjeta del plan. */
export function HomeCompassStep({ action, onNavigate }: {
  action: CompassAction;
  onNavigate: (screen: Screen) => void;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const progress = action.progress;
  return (
    <IonButton className="hm2-compass-primary" fill="clear" onClick={() => onNavigate(action.screen)}>
      <span className="hm2-compass-primary-layout">
        <span className="hm2-compass-dial" aria-hidden="true"><IonIcon icon={ICON[action.tone]} /></span>
        <span className="hm2-compass-copy">
          <span className="hm2-compass-eyebrow">
            {progress
              ? t("Siguiente paso · {done} de {total}", { done: number.format(progress.done), total: number.format(progress.total) })
              : t(action.eyebrow)}
          </span>
          <strong>{t(action.label)}</strong>
        </span>
        <IonIcon className="hm2-compass-arrow" icon={chevronForward} aria-hidden="true" />
      </span>
    </IonButton>
  );
}

/** La misma acción dentro de la tarjeta del plan, sin el acceso «Más». */
export function HomeCompassInline({ action, onNavigate }: {
  action: CompassAction;
  onNavigate: (screen: Screen) => void;
}) {
  return (
    <div className="hm2-compass hm2-compass-inline" data-tone={action.tone}>
      <div className="hm2-compass-surface">
        <HomeCompassStep action={action} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

export function HomeCompass({ action, contentRef, planRef, hasPlan, moreOpen, onNavigate, onMore }: {
  action: CompassAction;
  contentRef: RefObject<HTMLIonContentElement | null>;
  planRef: RefObject<HTMLDivElement | null>;
  hasPlan: boolean;
  moreOpen: boolean;
  onNavigate: (screen: Screen) => void;
  onMore: () => void;
}) {
  const { t } = useI18n();
  // El estado vive aquí: fijar o soltar la barra no vuelve a pintar todo Inicio.
  const visible = useCompassVisibility(contentRef, planRef, hasPlan);

  return (
    <nav slot="fixed" className="hm2-compass" data-tone={action.tone} aria-label={t("Brújula")}
      inert={!visible} aria-hidden={!visible || undefined}>
      <div className="hm2-compass-surface">
        <HomeCompassStep action={action} onNavigate={onNavigate} />
        <IonButton className="hm2-compass-more" fill="clear" aria-label={t("Más accesos")}
          aria-haspopup="dialog" aria-expanded={moreOpen} onClick={onMore}>
          <span className="hm2-compass-more-layout"><IonIcon icon={gridOutline} aria-hidden="true" />{t("Más")}</span>
        </IonButton>
      </div>
    </nav>
  );
}

const SHORTCUT_GROUPS = [
  { title: "Tu día", links: [
    { label: "Programa", screen: "wellness-plan", icon: calendarOutline },
    { label: "Protocolo", screen: "protocol", icon: listOutline },
    { label: "Cierre del día", screen: "wellness-checkin", icon: moonOutline },
  ] },
  { title: "Registros", links: [
    { label: "Nutrición", screen: "wellness-diet", icon: restaurantOutline },
    { label: "Ejercicio", screen: "wellness-exercise", icon: walkOutline },
    { label: "Signos vitales", screen: "wellness-vitals", icon: heartOutline },
    { label: "Control de medicamentos", screen: "medications", icon: fitnessOutline },
  ] },
] as const satisfies readonly { title: string; links: readonly { label: string; screen: Screen; icon: string }[] }[];

export function HomeCompassShortcuts({ onNavigate, ...sheet }: HomeActionSheetState & { onNavigate: (screen: Screen) => void }) {
  const { t } = useI18n();
  return (
    <HomeActionSheet {...sheet} kind="compass" title={t("Accesos de Inicio")}>
      {SHORTCUT_GROUPS.map(({ title, links }) => (
        <section className="hm2-compass-group" key={title} aria-label={t(title)}>
          <h3>{t(title)}</h3>
          <ul>{links.map(({ label, screen, icon }) => (
            <li key={screen}>
              <IonButton fill="clear" expand="block" onClick={() => onNavigate(screen)}>
                <span className="hm2-compass-link"><IonIcon icon={icon} aria-hidden="true" />{t(label)}</span>
              </IonButton>
            </li>
          ))}</ul>
        </section>
      ))}
    </HomeActionSheet>
  );
}
