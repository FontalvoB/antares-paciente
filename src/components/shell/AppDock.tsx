import { useContext, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { IonButton } from "@ionic/react";
import pearlSrc from "../../assets/home-v2/nav/nav-pearl.webp";
import ringSrc from "../../assets/home-v2/nav/nav-pearl-ring.webp";
import { PatientFooter } from "../patient-footer";
import { VitaVoiceCadence } from "../brand/VitaVoicePresence";
import { useApp } from "../../context/AppContext";
import { useI18n } from "../../i18n/I18nContext";
import { useVitaPanel } from "../../features/wellness/vita";
import type { TabScreen } from "../../navigation/back-stack";
import {
  DockExerciseIcon,
  DockHomeIcon,
  DockNutritionIcon,
  DockProfileIcon,
} from "./AppDockIcons";
import "./app-dock.css";

const ITEMS: readonly {
  screen: TabScreen;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}[] = [
  { screen: "home", label: "Inicio", Icon: DockHomeIcon },
  { screen: "wellness-diet", label: "Nutrición", Icon: DockNutritionIcon },
  { screen: "wellness-exercise", label: "Ejercicio", Icon: DockExerciseIcon },
  { screen: "prof", label: "Perfil", Icon: DockProfileIcon },
];

/**
 * Barra inferior de pestañas (Fase 2 · paso 1). La monta `PatientLayout` una
 * sola vez para Inicio, Nutrición, Ejercicio y Perfil: las páginas ya no la
 * montan. Cuatro destinos hermanos y, al centro, el orbe de Vita, que es una
 * acción (abre el panel o recupera la llamada), no una pestaña.
 *
 * Accesibilidad: `nav` con nombre único («Secciones») y `aria-current="page"`
 * en el destino activo. El activo no depende solo del color (WCAG 1.4.1):
 * icono y etiqueta pasan a iris (`currentColor`) y el icono gana una pastilla
 * de fondo (`--ui-primary-soft`). Sin `role="tablist"`: no hay paneles asociados.
 *
 * Convive con el compositor de Vita del pie: si una pantalla raíz muestra el
 * compositor (sesión guiada de Ejercicio), el dock se oculta por CSS
 * (`app-dock.css`) y vuelve al cerrar esa sesión.
 */
export function AppDock({ current }: { current: TabScreen }) {
  const footer = useContext(PatientFooter);
  const { navigate, voiceOpen, voiceMinimized, openVoice } = useApp();
  const vita = useVitaPanel();
  const { t } = useI18n();
  const activeCall = voiceOpen && voiceMinimized;
  const onVita = () => {
    if (activeCall) openVoice();
    // Sin panel montado que escuche, se abre la voz directamente.
    else if (!vita.open()) openVoice();
  };
  const item = ({ screen, label, Icon }: (typeof ITEMS)[number]) => {
    const active = screen === current;
    return (
      <IonButton
        // IonButton copia aria-* a su botón interno solo al montar: el dock
        // persiste entre pestañas, así que el botón se remonta cuando cambia
        // su estado activo para que aria-current no quede desactualizado.
        key={`${screen}:${active ? "current" : "idle"}`}
        fill="clear"
        className={`hm2-dock-item${active ? " is-current" : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          if (!active) navigate(screen);
        }}
      >
        <span className="hm2-dock-item-inner">
          <span className="hm2-dock-item-icon" data-dock-icon>
            <Icon />
          </span>
          <span className="hm2-dock-item-label">{t(label)}</span>
        </span>
      </IonButton>
    );
  };
  const dock = (
    <nav
      className="hm2-dock app-dock"
      data-app-dock
      aria-label={t("Secciones")}
    >
      {ITEMS.slice(0, 2).map(item)}
      {/* Botón nativo: IonButton solo copia aria-expanded al montar y quedaría
          desactualizado con el panel abierto (mismo caso que VitaOrb). */}
      <button
        type="button"
        className="hm2-dock-vita"
        aria-label={t(
          activeCall ? "Restaurar llamada" : "Abrir conversación con Vita",
        )}
        aria-haspopup="dialog"
        aria-expanded={!activeCall && vita.expanded ? "true" : "false"}
        onClick={onVita}
      >
        <span className="hm2-dock-vita-art" aria-hidden="true">
          <img
            className="hm2-dock-ring"
            src={ringSrc}
            alt=""
            width={90}
            height={90}
            draggable={false}
          />
          <img
            className="hm2-dock-pearl"
            src={pearlSrc}
            alt=""
            width={120}
            height={120}
            draggable={false}
          />
        </span>
        <span className="hm2-dock-call-meter" aria-hidden="true">
          <VitaVoiceCadence />
          Vita
        </span>
      </button>
      {ITEMS.slice(2).map(item)}
    </nav>
  );
  // Dentro del marco del paciente vive en el pie fijo; fuera (pruebas), en línea.
  if (footer === undefined) return dock;
  return footer ? createPortal(dock, footer) : null;
}
