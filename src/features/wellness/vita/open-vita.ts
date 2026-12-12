import type { VitaModuleId } from "./context";
import type { Screen } from "../../../types";

export type VitaVoiceRequest = {
  mode: "voice";
  autoStart: true;
  context: { source: VitaModuleId; screen: string };
};

const sources: Partial<Record<Screen, VitaModuleId>> = {
  home: "home", prof: "profile", protocol: "protocol", com: "community", medications: "medications",
  "wellness-diet": "diet", "wellness-exercise": "exercise", "wellness-goal": "goal",
  "wellness-checkin": "close-day", "wellness-weight": "weight", "wellness-symptoms": "symptoms",
  "wellness-plan": "plan", "wellness-year": "year", "wellness-notifications": "notifications",
  "wellness-vitals": "vitals", "wellness-privacy": "privacy",
};

export function vitaSource(screen: Screen): VitaModuleId {
  return sources[screen] ?? "home";
}

/** U17 acepta durante el gesto, antes de pedir permisos o esperar la red. */
export function openVita(request: VitaVoiceRequest): boolean {
  return !window.dispatchEvent(new CustomEvent<VitaVoiceRequest>("vita:open", {
    cancelable: true, detail: request,
  }));
}
