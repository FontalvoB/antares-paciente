import { parseCapture, type CaptureAction } from "../services/chat/vita-capture";
import { canShowChatAction } from "./chatNutritionVisibility";
import type { NavigationTarget } from "../types";

export type VitaDestination = "program" | "nutrition" | "assessments" | "podcast" | "exercise" | "progress";
export type VitaAction = VitaResourceAction | CaptureAction;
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
  return raw.flatMap<VitaAction>(item => {
    if (item?.type === "capture_proposal") {
      const proposal = parseCapture(item);
      if (!proposal || seen.has(proposal.proposalId)) return [];
      seen.add(proposal.proposalId);
      return [proposal];
    }
    if (!item || typeof item !== "object" || item.type !== "navigate"
      || !Object.hasOwn(vitaDestinations, item.destination)
      || typeof item.localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.localDate)
      || typeof item.resourceVersion !== "string" || !item.resourceVersion.trim()
      || !canShowChatAction(item.destination, vitaDestinations[item.destination as VitaDestination].label)) return [];
    return [{ type: "navigate" as const, destination: item.destination as VitaDestination,
      localDate: item.localDate, resourceVersion: item.resourceVersion,
      ...(typeof item.resourceId === "string" ? { resourceId: item.resourceId } : {}) }];
  });
}
