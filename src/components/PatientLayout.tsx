import { useState, type ReactNode } from "react";
import type { Screen } from "../types";
import { PatientFooter } from "./patient-footer";
import { PatientMenu } from "./PatientMenu";
import { VitaEntry } from "../features/wellness/vita";

export function PatientLayout({ children, screen, guidedModule, allowVita = true }: {
  children: ReactNode; screen?: Screen; guidedModule?: "assessments" | "goal"; allowVita?: boolean;
}) {
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const pageHasMenu = screen === "home" || screen === "wellness-plan" || screen === "prof";
  return <PatientFooter.Provider value={footer}>
    <div className="patient-layout" data-patient-screen={guidedModule ?? screen}>
      {!guidedModule && !pageHasMenu && <PatientMenu />}
      <div className="patient-page">{children}</div>
      <footer className="patient-footer" ref={setFooter} />
      {guidedModule ? allowVita && <VitaEntry module={guidedModule} /> : <>
        {screen === "com" && <VitaEntry module="community" />}
        {screen === "medications" && <VitaEntry module="medications" />}
      </>}
    </div>
  </PatientFooter.Provider>;
}
