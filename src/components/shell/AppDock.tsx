import { useCallback, useContext, useLayoutEffect, useRef, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { IonButton } from "@ionic/react";
import { DockVitaOrb, type DockVitaOrbProps } from "../brand/DockVitaOrb";
import { SosQuickAccess } from "../SosQuickAccess";
import { PatientFooter } from "../patient-footer";
import { useApp } from "../../context/AppContext";
import { useI18n } from "../../i18n/I18nContext";
import { VitaBubbleHost } from "../../features/wellness/vita/VitaBubbleHost";
import { openVita, vitaSource } from "../../features/wellness/vita/open-vita";
import { useVitaPanel } from "../../features/wellness/vita";
import { useVitaWakeListening } from "../../features/wellness/vita/wake-listening";
import type { Screen } from "../../types";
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
 * PatientLayout mantiene la barra al navegar. En los detalles ningún destino
 * se marca como actual. SOS ocupa el centro y Vita flota fuera de la navegación.
 *
 * Accesibilidad: `nav` con nombre único («Secciones») y `aria-current="page"`
 * en el destino activo. El activo no depende solo del color (WCAG 1.4.1):
 * icono y etiqueta pasan a iris (`currentColor`) y el icono gana una pastilla
 * de fondo (`--ui-primary-soft`). Sin `role="tablist"`: no hay paneles asociados.
 */
export function AppDock({ current, vitaOrb }: { current: Screen; vitaOrb?: DockVitaOrbProps }) {
  const footer = useContext(PatientFooter);
  const { navigate, voiceOpen, voiceMinimized, openVoice } = useApp();
  const vita = useVitaPanel();
  const listening = useVitaWakeListening();
  const { t } = useI18n();
  const activeCall = voiceOpen && voiceMinimized;
  const onVita = () => {
    const context = { source: vitaSource(current), screen: current };
    if (voiceOpen || !openVita({ mode: "voice", autoStart: true, context })) openVoice();
  };
  const handlers = useRef({ press: vitaOrb?.onPress ?? onVita, hold: vitaOrb?.onLongPress ?? (voiceOpen ? openVoice : vita.open) });
  useLayoutEffect(() => {
    handlers.current = { press: vitaOrb?.onPress ?? onVita, hold: vitaOrb?.onLongPress ?? (voiceOpen ? openVoice : vita.open) };
  });
  const press = useCallback(() => handlers.current.press(), []);
  const hold = useCallback(() => handlers.current.hold(), []);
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
    <>
      <nav
        className="hm2-dock app-dock"
        data-app-dock
        aria-label={t("Secciones")}
      >
        {ITEMS.slice(0, 2).map(item)}
        <SosQuickAccess />
        {ITEMS.slice(2).map(item)}
      </nav>
      <div className="vita-landing">
        <DockVitaOrb
          state={vitaOrb?.state ?? (activeCall ? undefined : vita.state)}
          onPress={press}
          onLongPress={hold}
          paused={vita.expanded || (voiceOpen && !voiceMinimized)}
          activeCall={activeCall}
          expanded={vita.expanded}
          listening={listening}
        />
        <VitaBubbleHost key={current} source={vitaSource(current)} blocked={voiceOpen || vita.expanded} />
      </div>
    </>
  );
  // Dentro del marco del paciente vive en el pie fijo; fuera (pruebas), en línea.
  if (footer === undefined) return dock;
  return footer ? createPortal(dock, footer) : null;
}
