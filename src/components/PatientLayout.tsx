import { useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Capacitor } from "@capacitor/core";
import { useApp } from "../context/AppContext";
import { canGoBackFrom } from "../navigation/back-stack";
import { useEdgeSwipeBack } from "./shell/useEdgeSwipeBack";
import { useHardwareBack } from "./shell/useHardwareBack";
import { InstantEnterContext, ScreenPeekContext } from "./shell/screen-peek";
import type { Screen } from "../types";
import { PatientFooter } from "./patient-footer";
import { PatientMenu } from "./PatientMenu";
import { VitaEntry, useVitaPanel } from "../features/wellness/vita";
import { DockVitaOrb, type DockVitaOrbProps } from "./brand/DockVitaOrb";
import { SosQuickAccess } from "./SosQuickAccess";
import { openVita } from "../features/wellness/vita/open-vita";
import { AppDock } from "./shell/AppDock";

type GuidedModule = "assessments" | "goal";

/**
 * Escenario del paciente: el marco de la pantalla actual y, solo mientras se
 * arrastra el gesto de volver, la pantalla de destino pintada detrás.
 */
export function PatientLayout({
  children,
  screen,
  guidedModule,
  allowVita = true,
  vitaOrb,
  renderPeek,
  onSwipeBack,
}: {
  children: ReactNode;
  screen?: Screen;
  guidedModule?: GuidedModule;
  allowVita?: boolean;
  /** El asistente controla los gestos y la expresión. El marco conserva el botón. */
  vitaOrb?: DockVitaOrbProps;
  /** Contenido de una pantalla para pintarla detrás del gesto (sin él, solo fondo y sombra). */
  renderPeek?: (target: Screen) => ReactNode;
  /** Volver al completar el gesto (por defecto `goBack`). */
  onSwipeBack?: () => void;
}) {
  const { canGoBack, goBack, backTarget, afterBackTarget } = useApp();
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [peeking, setPeeking] = useState(false);
  // Android ya envía "atrás" desde el borde (gestos del sistema): ahí basta el
  // botón atrás; en iOS y web, el gesto de borde lo damos nosotros.
  const edgeSwipe =
    canGoBack && !guidedModule && Capacitor.getPlatform() !== "android";
  useEdgeSwipeBack(panel, {
    enabled: edgeSwipe,
    onBack: onSwipeBack ?? goBack,
    onPeek: setPeeking,
    progressHost: stage,
  });
  useHardwareBack({ canGoBack: canGoBack && !guidedModule, onBack: goBack });
  const peekNav = useMemo(
    () => ({
      canGoBack: canGoBackFrom(backTarget),
      backTarget: afterBackTarget ?? "home",
    }),
    [backTarget, afterBackTarget],
  );
  return (
    <div className="patient-stage" ref={stage}>
      {edgeSwipe && peeking && renderPeek && (
        <ScreenPeekContext.Provider value={peekNav}>
          <InstantEnterContext.Provider value>
            <LayoutFrame screen={backTarget} peek>
              {renderPeek(backTarget)}
            </LayoutFrame>
          </InstantEnterContext.Provider>
        </ScreenPeekContext.Provider>
      )}
      <LayoutFrame
        ref={panel}
        screen={screen}
        guidedModule={guidedModule}
        allowVita={allowVita}
        vitaOrb={vitaOrb}
      >
        {children}
      </LayoutFrame>
    </div>
  );
}

/**
 * La navegación permanece en el pie, también en los detalles. Los módulos
 * guiados conservan el compositor de Vita y su propia salida.
 */
function LayoutFrame({
  children,
  screen,
  guidedModule,
  allowVita = true,
  vitaOrb,
  peek = false,
  ref,
}: {
  children: ReactNode;
  screen?: Screen;
  guidedModule?: GuidedModule;
  allowVita?: boolean;
  vitaOrb?: DockVitaOrbProps;
  peek?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const { screen: appScreen, voiceOpen, voiceMinimized, openVoice } = useApp();
  const vita = useVitaPanel();
  const pageHasMenu =
    screen === "home" || screen === "wellness-plan" || screen === "prof";
  const dockScreen = guidedModule ? undefined : screen;
  return (
    <PatientFooter.Provider value={footer}>
      <div
        className={peek ? "patient-layout patient-peek" : "patient-layout"}
        data-patient-screen={guidedModule ?? screen}
        // La pantalla que asoma es solo imagen: ni foco, ni lector, ni toques.
        inert={peek || undefined}
        aria-hidden={peek || undefined}
      >
        {/* Primero en el árbol para que su portal quede antes que el de Vita
            en el pie (mismo orden que cuando lo montaba cada página). */}
        {!peek && dockScreen && <AppDock current={dockScreen} vitaOrb={vitaOrb} />}
        {/* Lo que viaja con el gesto: barra y página. El pie (compositor de
            Vita) queda fijo, como una barra inferior de iOS. */}
        <div className="patient-screen" ref={ref}>
          {!guidedModule && !pageHasMenu && <PatientMenu />}
          <div className="patient-page">{children}</div>
        </div>
        <footer className="patient-footer" ref={setFooter}>
          {guidedModule && (
            <div className="vita-landing guided-actions">
              <SosQuickAccess />
              {allowVita && <DockVitaOrb state={vita.state} paused={vita.expanded || (voiceOpen && !voiceMinimized)}
                expanded={vita.expanded} activeCall={voiceOpen && voiceMinimized}
                onPress={() => {
                  const context = { source: guidedModule, screen: appScreen };
                  if (voiceOpen || !openVita({ mode: "voice", autoStart: true, context })) openVoice();
                }} onLongPress={vita.open} />}
            </div>
          )}
        </footer>
        {guidedModule ? (
          allowVita && <VitaEntry module={guidedModule} />
        ) : (
          <>
            {!peek && allowVita && screen === "wellness-health" && <VitaEntry module="weight" composer={false} />}
            {!peek && allowVita && screen === "wellness-symptoms" && <VitaEntry module="symptoms" composer={false} />}
            {screen === "com" && <VitaEntry module="community" />}
            {screen === "medications" && <VitaEntry module="medications" />}
          </>
        )}
      </div>
    </PatientFooter.Provider>
  );
}
