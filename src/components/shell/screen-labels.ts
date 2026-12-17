import type { Screen } from "../../types";

/**
 * Nombre corto de cada pantalla para la etiqueta de "volver" (patrón iOS:
 * el chevron indica adónde se vuelve). Claves de i18n existentes en es/en.
 */
export const SCREEN_LABELS: Record<Screen, string> = {
  home: "Inicio",
  "wellness-plan": "Tu plan",
  protocol: "Protocolo de hoy",
  "wellness-diet": "Nutrición",
  "wellness-vitals": "Signos vitales",
  "wellness-checkin": "Cerrar el día",
  "wellness-notifications": "Notificaciones",
  "wellness-goal": "Objetivo",
  "wellness-exercise": "Ejercicio",
  "wellness-privacy": "Privacidad y datos",
  "wellness-year": "Año 365",
  prof: "Perfil",
  com: "Comunidad",
  medications: "Control de medicamentos",
  "wellness-supplements": "Suplementos",
  "wellness-supplements-new": "Registrar suplemento",
  "wellness-symptoms": "Registrar síntomas",
  "wellness-emergency": "Contacto de emergencia",
  "wellness-health": "Salud",
  "wellness-pace": "Acelerar",
  "wellness-points": "Tus puntos",
};
