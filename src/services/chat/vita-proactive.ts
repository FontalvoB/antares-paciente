import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { apiFetch } from "../../utils/apiClient";
import { fetchNotifications } from "../notifications/notifications-service";
import type { Screen } from "../../types";

export interface VitaPreferences {
  enabled: boolean;
  channels: { push: boolean; chat: boolean; whatsapp: boolean; voice: boolean };
  maxPerDay: number;
  quietStart: string;
  quietEnd: string;
  quietModeUntil: string | null;
  mutedTopics: string[];
  consentVersion: string | null;
  currentConsentVersion: string;
}

const path = "/api/v1/people/me/vita-proactive/preferences";
export const readVitaPreferences = (signal?: AbortSignal) =>
  apiFetch<VitaPreferences>(path, { signal, cache: "no-store" });

export function changeVitaPush(prefs: VitaPreferences, push: boolean, signal?: AbortSignal) {
  const { channels, maxPerDay, quietStart, quietEnd, quietModeUntil, mutedTopics } = prefs;
  return apiFetch<VitaPreferences>(path, {
    method: "PUT", signal,
    expectedUserId: sessionUserId(getAccessToken()),
    body: {
      enabled: push || (prefs.enabled && (channels.chat || channels.whatsapp || channels.voice)),
      channels: { ...channels, push }, maxPerDay, quietStart, quietEnd, quietModeUntil, mutedTopics,
      consentVersion: push ? prefs.currentConsentVersion : prefs.consentVersion,
    },
  });
}

// El servidor identifica el tema. Nunca ejecutar una ruta o una URL recibida.
const destinations = {
  plan_idle: "wellness-plan", streak_risk: "protocol", measure_due: "wellness-vitals",
  checkin_wrap: "wellness-checkin", welcome_back: "home",
} as const satisfies Record<string, Screen>;

export async function verifiedVitaPush(data: Record<string, unknown>, body: string) {
  const { event_id: id, topic } = data;
  if (data.type !== "vita_proactive" || typeof topic !== "string" || !Object.prototype.hasOwnProperty.call(destinations, topic) ||
    typeof id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) || !body.trim()) return null;
  // El event_id y el id de la bandeja son distintos. Mostrar únicamente un
  // mensaje que también esté en la bandeja de la cuenta autenticada.
  const [prefs, inbox] = await Promise.all([readVitaPreferences(), fetchNotifications(1, 50)]);
  if (!prefs.enabled || !prefs.channels.push || !prefs.consentVersion ||
    prefs.consentVersion !== prefs.currentConsentVersion || prefs.mutedTopics.includes(topic)) return null;
  const match = inbox.items.find(row => row.type === "vita_proactive" && row.channel === "push" &&
    row.message.trim() === body.trim());
  if (!match) return null;
  return { id, screen: destinations[topic as keyof typeof destinations], text: match.message };
}
