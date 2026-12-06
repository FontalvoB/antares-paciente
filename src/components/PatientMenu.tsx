import { useContext, useRef, useState, type ReactNode } from "react";
import { IonButton, IonIcon, IonPopover } from "@ionic/react";
import { useReducedMotion } from "framer-motion";
import {
  barbellOutline, calendarOutline, checkmarkDoneOutline, clipboardOutline, ellipsisHorizontal,
  homeOutline, leafOutline, medkitOutline, notificationsOutline, peopleOutline, personOutline,
  shieldCheckmarkOutline, sunnyOutline, timeOutline,
} from "ionicons/icons";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n/I18nContext";
import type { Screen } from "../types";
import { LanguageToggle } from "./LanguageToggle";
import { BackButton } from "./shell/BackButton";
import { SCREEN_LABELS } from "./shell/screen-labels";
import { ScreenPeekContext } from "./shell/screen-peek";

const primary = [
  ["home", "Inicio", homeOutline], ["wellness-diet", "Nutrición", leafOutline],
  ["wellness-exercise", "Ejercicio", barbellOutline], ["prof", "Perfil", personOutline],
] as const;
const more = [
  ["wellness-plan", "Tu Plan de Bienestar", calendarOutline], ["protocol", "Protocolo de hoy", sunnyOutline],
  ["wellness-checkin", "Cerrar el día", checkmarkDoneOutline], ["com", "Comunidad", peopleOutline],
  ["medications", "Control de medicamentos", medkitOutline], ["wellness-notifications", "Notificaciones", timeOutline],
] as const;

export function PatientMenu({ leading, extraActions, onInbox, onNotifications }: {
  leading?: ReactNode; extraActions?: ReactNode; onInbox?: () => void; onNotifications?: () => void;
}) {
  const app = useApp();
  const { screen, navigate, openTests, openPanic, goBack } = app;
  // Detrás del gesto de volver, la barra muestra el "volver" de su propia pantalla.
  const { canGoBack, backTarget } = useContext(ScreenPeekContext) ?? app;
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const [anchor, setAnchor] = useState<Event>();
  const pendingAction = useRef<(() => void) | null>(null);
  const choose = (action: () => void) => {
    pendingAction.current = action;
    setAnchor(undefined);
  };
  const didDismiss = () => {
    setAnchor(undefined);
    const action = pendingAction.current;
    pendingAction.current = null;
    action?.();
  };
  const row = (label: string, icon: string) => (
    <span className="patient-menu-row">
      <span className="patient-menu-icon"><IonIcon icon={icon} aria-hidden="true" /></span>
      <span>{t(label)}</span>
    </span>
  );
  const link = ([target, label, icon]: readonly [Screen, string, string]) => (
    <IonButton key={target} fill="clear" aria-current={screen === target ? "page" : undefined}
      onClick={() => choose(() => navigate(target))}>
      {row(label, icon)}
    </IonButton>
  );
  return <div className="patient-toolbar">
    {/* Volver común (aw-ux-base): en toda pantalla con historial, antes de la marca. */}
    {canGoBack && <BackButton label={SCREEN_LABELS[backTarget]} onBack={goBack} compact={Boolean(leading)} />}
    {leading}
    <div className="patient-toolbar-actions">
      {extraActions}
      <IonButton className="patient-sos" fill="clear" data-sos-access onClick={openPanic} aria-label={t("Abrir SOS de emergencia")}>SOS</IonButton>
      <IonButton fill="clear" aria-label={t(onInbox ? "Bandeja" : "Notificaciones")}
        onClick={onInbox ?? onNotifications ?? (() => navigate("wellness-notifications"))}><IonIcon slot="icon-only" icon={notificationsOutline} /></IonButton>
      <IonButton fill="clear" aria-label={t("Más opciones")} aria-haspopup="dialog" aria-expanded={!!anchor}
        onClick={event => setAnchor(event.nativeEvent)}><IonIcon slot="icon-only" icon={ellipsisHorizontal} /></IonButton>
    </div>
    <IonPopover className="patient-menu" isOpen={!!anchor} event={anchor} alignment="end" side="bottom" arrow={false}
      animated={!reducedMotion} onDidDismiss={didDismiss}>
      <nav aria-label={t("Navegación principal")}>
        <h2>{t("Mi bienestar")}</h2>
        <div className="patient-shortcuts">
          {primary.map(link)}
          <IonButton fill="clear" className="patient-menu-sos" data-sos-access onClick={() => choose(openPanic)}>{row("SOS", shieldCheckmarkOutline)}</IonButton>
        </div>
        <div className="patient-menu-list">
          {more.map(link)}
          <IonButton fill="clear" onClick={() => choose(openTests)}>{row("Continuar cuestionarios", clipboardOutline)}</IonButton>
        </div>
        <LanguageToggle />
      </nav>
    </IonPopover>
  </div>;
}
