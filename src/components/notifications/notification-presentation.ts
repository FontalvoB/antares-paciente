import type { InAppNotification } from "../../services/notifications/types";
import type { Screen } from "../../types";

/** Destino existente; nunca se interpreta una URL que venga en el aviso. */
export function resolveNotificationTarget(type: string): Screen | null {
  if (type === "medication_reminder") return "medications";
  if (type.startsWith("appointment_")) return "home";
  if (type.startsWith("hydration_") || type.startsWith("nutrition_")) return "wellness-diet";
  if (type.startsWith("streak_") || type.startsWith("racha_")) return "protocol";
  if (type.startsWith("chat_")) return "home";
  if (type.startsWith("community_") || type.startsWith("club_")) return "home";
  return null;
}

export function notificationActionLabel(type: string): string | null {
  if (type === "health_test_reminder") return "Continuar cuestionarios";
  switch (resolveNotificationTarget(type)) {
    case "medications": return "Abrir control de medicamentos";
    case "wellness-diet": return "Abrir nutrición";
    case "protocol": return "Abrir protocolo";
    default: return null;
  }
}

export function requiresAction(item: Pick<InAppNotification, "type" | "priority" | "readAt">): boolean {
  if (item.readAt !== null) return false;
  const priority = (item.priority ?? "").toLowerCase();
  return priority === "high" || priority === "urgent" ||
    item.type === "health_test_reminder" || item.type === "medication_reminder" ||
    item.type.startsWith("hydration_");
}
