import { useContext } from "react";
import { createPortal } from "react-dom";
import { IonButton } from "@ionic/react";
import homeIcon from "../../../assets/home-v2/nav/nav-home.svg";
import nutritionIcon from "../../../assets/home-v2/nav/nav-nutrition.svg";
import exerciseIcon from "../../../assets/home-v2/nav/nav-exercise.svg";
import profileIcon from "../../../assets/home-v2/nav/nav-profile.svg";
import pearlSrc from "../../../assets/home-v2/nav/nav-pearl.webp";
import ringSrc from "../../../assets/home-v2/nav/nav-pearl-ring.webp";
import { PatientFooter } from "../../../components/patient-footer";
import { NotificationAnchor } from "../../../components/notifications/notification-anchor";
import { VitaVoiceCadence } from "../../../components/brand/VitaVoicePresence";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import "./dock.css";

const ITEMS: readonly { screen: Screen; label: string; icon: string }[] = [
  { screen: "home", label: "Inicio", icon: homeIcon },
  { screen: "wellness-diet", label: "Nutrición", icon: nutritionIcon },
  { screen: "wellness-exercise", label: "Ejercicio", icon: exerciseIcon },
  { screen: "prof", label: "Perfil", icon: profileIcon },
];

/**
 * Barra flotante del Pase 2 (AWA-210, P2 · 01/06/15): cuatro destinos reales
 * y, al centro, el orbe de Vita, que abre el mismo panel que la nube.
 * Sustituye al compositor del pie en los destinos de la barra (Inicio,
 * Nutrición y Ejercicio); el resto de pantallas conservan el compositor.
 */
export function HomeDock({
  vitaExpanded,
  onVita,
  current = "home",
}: {
  vitaExpanded: boolean;
  onVita: () => void;
  /** Destino activo de la barra. */
  current?: Screen;
}) {
  const footer = useContext(PatientFooter);
  const attachNoticeAnchor = useContext(NotificationAnchor);
  const { navigate, voiceOpen, voiceMinimized, openVoice } = useApp();
  const activeCall = voiceOpen && voiceMinimized;
  const { t } = useI18n();
  const item = ({ screen, label, icon }: (typeof ITEMS)[number]) => {
    const active = screen === current;
    return (
      <IonButton
        key={screen}
        fill="clear"
        className={`hm2-dock-item${active ? " is-current" : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={() => { if (!active) navigate(screen); }}
      >
        <span className="hm2-dock-item-inner">
          <img src={icon} alt="" width={24} height={24} aria-hidden="true" draggable={false} />
          <span>{t(label)}</span>
        </span>
      </IonButton>
    );
  };
  const dock = (
    <nav ref={attachNoticeAnchor} className="hm2-dock" aria-label={t("Navegación principal")}>
      {ITEMS.slice(0, 2).map(item)}
      {/* Botón nativo: IonButton solo copia aria-expanded al montar y quedaría
          desactualizado con el panel abierto (mismo caso que VitaOrb). */}
      <button
        type="button"
        className="hm2-dock-vita"
        aria-label={t(activeCall ? "Restaurar llamada" : "Abrir conversación con Vita")}
        aria-haspopup="dialog"
        aria-expanded={!activeCall && vitaExpanded ? "true" : "false"}
        onClick={activeCall ? openVoice : onVita}
      >
        <span className="hm2-dock-vita-art" aria-hidden="true">
          <img className="hm2-dock-ring" src={ringSrc} alt="" width={90} height={90} draggable={false} />
          <img className="hm2-dock-pearl" src={pearlSrc} alt="" width={120} height={120} draggable={false} />
        </span>
        <span className="hm2-dock-call-meter" aria-hidden="true"><VitaVoiceCadence />Vita</span>
      </button>
      {ITEMS.slice(2).map(item)}
    </nav>
  );
  // Dentro del marco del paciente vive en el pie fijo; fuera (pruebas), en línea.
  if (footer === undefined) return dock;
  return footer ? createPortal(dock, footer) : null;
}
