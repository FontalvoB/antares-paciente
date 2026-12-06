import { useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { useApp } from "../context/AppContext";
import { useEdgeSwipeBack } from "./shell/useEdgeSwipeBack";
import { useHardwareBack } from "./shell/useHardwareBack";
import type { Screen } from "../types";
import { PatientFooter } from "./patient-footer";
import { PatientMenu } from "./PatientMenu";
import { VitaEntry } from "../features/wellness/vita";

export function PatientLayout({ children, screen, guidedModule, allowVita = true }: {
  children: ReactNode; screen?: Screen; guidedModule?: "assessments" | "goal"; allowVita?: boolean;
}) {
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const { canGoBack, goBack } = useApp();
  const layout = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  // Android ya envía "atrás" desde el borde (gestos del sistema): ahí basta el
  // botón atrás; en iOS y web, el gesto de borde lo damos nosotros.
  const edgeSwipe = canGoBack && !guidedModule && Capacitor.getPlatform() !== "android";
  useEdgeSwipeBack(page, { enabled: edgeSwipe, onBack: goBack, indicatorHost: layout });
  useHardwareBack({ canGoBack: canGoBack && !guidedModule, onBack: goBack });
  const pageHasMenu = screen === "home" || screen === "wellness-plan" || screen === "prof";
  return <PatientFooter.Provider value={footer}>
    <div className="patient-layout" ref={layout} data-patient-screen={guidedModule ?? screen}>
      {!guidedModule && !pageHasMenu && <PatientMenu />}
      <div className="patient-page" ref={page}>{children}</div>
      {edgeSwipe && <span className="ui-edge-swipe" aria-hidden="true" />}
      <footer className="patient-footer" ref={setFooter} />
      {guidedModule ? allowVita && <VitaEntry module={guidedModule} /> : <>
        {screen === "com" && <VitaEntry module="community" />}
        {screen === "medications" && <VitaEntry module="medications" />}
      </>}
    </div>
  </PatientFooter.Provider>;
}
