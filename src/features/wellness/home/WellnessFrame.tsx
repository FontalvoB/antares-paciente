import { PatientSheet } from "../../../components/shell/PatientSheet";
import { CompanionOrb } from "../../../components/brand/CompanionOrb";
import { useState, type ReactNode } from "react";
import { IonButton, IonContent, IonIcon, IonModal } from "@ionic/react";
import { closeOutline, sparklesOutline } from "ionicons/icons";
import { Screen, Scroll } from "../../../components/Screen";
import { PatientMenu } from "../../../components/PatientMenu";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { useVitaPanel } from "../vita";
import { PerlaOrb } from "../../../components/brand/PerlaOrb";
import { ModuleHeading, type ModuleMarkId } from "../../../components/shell/ModuleHeading";
import "./wellness-home.css";

/**
 * Marco de Inicio y sus vistas hermanas. `title` sustituye el saludo por el
 * titular propio de la vista (p. ej. "Tu Plan de Bienestar"), para que no se lea
 * como un Inicio duplicado. Con `module`, el titular lleva la marca del módulo.
 */
export function WellnessFrame({ children, inbox, homeComposer, compact = false, title, module }: { children: ReactNode; inbox?: ReactNode; homeComposer?: ReactNode; compact?: boolean; title?: string; module?: ModuleMarkId }) {
  const { user, openVoice } = useApp();
  const { t } = useI18n();
  const [inboxOpen, setInboxOpen] = useState(false);
  const name = user.nombre?.trim().split(/\s+/)[0];
  // KAN-167: entrada única de Vita. El orbe y el compositor abren el panel de
  // VitaEntry (voz, texto e imagen); si la pantalla no monta ese panel, abren la voz.
  const vita = useVitaPanel();
  const askVita = () => { if (!vita.open()) openVoice(); };
  return <Screen hideNav className={homeComposer ? "wh-screen wh-screen-home" : compact ? "wh-screen wh-screen-compact" : "wh-screen"}>
    <Scroll noNav className="wh-scroll">
      <div className="wh-content">
        <header className="wh-header">
          {/* El volver lo pinta PatientMenu con el historial (aw-ux-base). */}
          <PatientMenu onInbox={inbox ? () => setInboxOpen(true) : undefined} />
          <div className={homeComposer ? "wh-home-hero" : undefined}>
            <div className="wh-welcome">
              <button type="button" className="wh-orb-button" onClick={askVita} aria-label={compact || homeComposer ? t("Abrir conversación con Vita") : t("Hablar con Vita")} aria-haspopup="dialog" aria-expanded={vita.expanded ? "true" : "false"}>{title ? <CompanionOrb inline /> : <PerlaOrb size="md" expressive className="wh-orb-perla" />}</button>
              <div className="wh-bubble">
                <p>{homeComposer && <strong className="wh-home-vita-name">{t("Vita")}</strong>}{t("Tu Agente de Bienestar IA")}</p>
                <h1>{title && module ? <ModuleHeading module={module}>{title}</ModuleHeading> : title ?? (name ? t("¡Hola, {name}!", { name }) : t("¡Hola!"))}</h1>
              </div>
            </div>
            {homeComposer}
          </div>
        </header>
        {children}
      </div>
    </Scroll>
    <PatientSheet isOpen={inboxOpen} onRequestClose={() => setInboxOpen(false)} onDidDismiss={() => setInboxOpen(false)}
      heading={t("Bandeja")} headingId="wh-frame-inbox-title" className="wh-detail-modal">
      <IonContent><div className="wh-modal-content">{inbox}</div></IonContent>
    </PatientSheet>
  </Screen>;
}

export function WellnessPreview({ title, open, onClose, icon = sparklesOutline }: { title: string; open: boolean; onClose: () => void; icon?: string }) {
  const { t } = useI18n();
  return <IonModal isOpen={open} onDidDismiss={onClose} className="wh-detail-modal">
    <div className="wh-preview wh-modal-content"><IonButton fill="clear" className="wh-modal-close" onClick={onClose} aria-label={t("Cerrar")}><IonIcon icon={closeOutline} /></IonButton>
      <IonIcon className="wh-preview-icon" icon={icon} /><h2>{title && t(title)}</h2><p>{t("Próximamente")}</p><p>{t("Estamos preparando este espacio para ti. Por ahora, puedes continuar con las actividades de tu plan.")}</p><IonButton onClick={onClose}>{t("Volver")}</IonButton>
    </div>
  </IonModal>;
}
