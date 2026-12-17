import { parseCapture, type CaptureAction } from "../services/chat/vita-capture";
import { canShowChatAction } from "./chatNutritionVisibility";
import type { NavigationTarget, Screen } from "../types";

export type VitaDestination = "program" | "nutrition" | "assessments" | "podcast" | "exercise" | "progress";
export const vitaScreens: Record<Screen, string> = {
  home: "Inicio", "wellness-plan": "Mi plan", protocol: "Protocolo",
  "wellness-diet": "Nutrición", "wellness-exercise": "Ejercicios", "wellness-vitals": "Signos vitales",
  "wellness-checkin": "Cierre del día", "wellness-notifications": "Notificaciones", "wellness-goal": "Mi objetivo",
  "wellness-privacy": "Privacidad", "wellness-year": "Mi año", prof: "Perfil", com: "Comunidad",
  medications: "Control de medicamentos", "wellness-supplements": "Suplementos", "wellness-supplements-new": "Nuevo suplemento",
  "wellness-symptoms": "Síntomas", "wellness-emergency": "Contacto de emergencia", "wellness-health": "Salud", "wellness-pace": "Acelerar", "wellness-points": "Tus puntos",
};
export type VitaAction = VitaResourceAction | CaptureAction
  | { type: "navigate"; destination: Screen }
  | { type: "open_sos"; motivo: string }
  | { type: "guided_workout"; ref: string };
export interface VitaResourceAction {
  type: "navigate";
  destination: VitaDestination;
  resourceId?: string;
  localDate: string;
  resourceVersion: string;
}
export interface VitaEnvelope<T = unknown> {
  status: "ok" | "empty" | "unavailable" | "forbidden" | "stale";
  asOf: string;
  localDate: string | null;
  resourceVersion: string | null;
  data: T | null;
  actions: VitaAction[];
  sources: Array<{ capability: string; caseUse: string }>;
}

export const vitaDestinations: Record<VitaDestination, { screen?: NavigationTarget; label: string }> = {
  program: { screen: "protocol", label: "Protocolo" },
  nutrition: { screen: "wellness-diet", label: "Nutrición" },
  assessments: { label: "Evaluaciones" },
  podcast: { screen: "program-podcast", label: "Podcast" },
  exercise: { screen: "wellness-exercise", label: "Ejercicios" },
  progress: { screen: "wellness-vitals", label: "Progreso" },
};

/** Solo acciones estructuradas. Nunca interpretar el texto del asistente. */
export function normalizeVitaActions(raw: unknown): VitaAction[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const actions = raw.flatMap<VitaAction>(item => {
    if (!item || typeof item !== "object") return [];
    if (item.type === "open_sos" && typeof item.motivo === "string" && item.motivo.trim() && !seen.has("sos")) {
      seen.add("sos");
      return [{ type: "open_sos", motivo: item.motivo }];
    }
    if (item.type === "guided_workout" && typeof item.ref === "string" && item.ref.trim() && !seen.has("workout:" + item.ref)) {
      seen.add("workout:" + item.ref);
      return [{ type: "guided_workout", ref: item.ref }];
    }
    if (item?.type === "capture_proposal") {
      const proposal = parseCapture(item);
      if (!proposal || seen.has("capture:" + proposal.proposalId)) return [];
      seen.add("capture:" + proposal.proposalId);
      return [proposal];
    }
    if (item.type !== "navigate" || typeof item.destination !== "string") return [];
    const legacy = Object.hasOwn(vitaDestinations, item.destination)
      ? vitaDestinations[item.destination as VitaDestination] : undefined;
    if (!("localDate" in item || "resourceVersion" in item) && item.resourceId == null) {
      // AWA-217: «Peso e IMC» pasó a Salud; las acciones guardadas con la ruta vieja siguen abriendo.
      const target = legacy?.screen ?? (item.destination === "wellness-weight" ? "wellness-health" : item.destination);
      if (!Object.hasOwn(vitaScreens, target) || seen.has(target) || !canShowChatAction(target, vitaScreens[target as Screen])) return [];
      seen.add(target);
      return [{ type: "navigate", destination: target as Screen }];
    }
    if (!legacy
      || typeof item.localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.localDate)
      || typeof item.resourceVersion !== "string" || !item.resourceVersion.trim()
      || !canShowChatAction(item.destination, vitaDestinations[item.destination as VitaDestination].label)) return [];
    return [{ type: "navigate" as const, destination: item.destination as VitaDestination,
      localDate: item.localDate, resourceVersion: item.resourceVersion,
      ...(typeof item.resourceId === "string" ? { resourceId: item.resourceId } : {}) }];
  });
  return actions.sort((a, b) => Number(b.type === "open_sos") - Number(a.type === "open_sos"));
}
