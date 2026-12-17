export type Screen =
  | "home"
  | "wellness-plan"
  | "protocol"
  | "wellness-diet"
  | "wellness-vitals"
  | "wellness-checkin"
  | "wellness-notifications"
  | "wellness-goal"
  | "wellness-exercise"
  | "wellness-privacy"
  | "wellness-year"
  | "prof"
  // KAN-135: módulos reactivados, entrada desde menú/perfil/plan.
  | "com"
  | "medications"
  // Accesos «Para ahora» de Inicio: vistas completas con volver a Inicio.
  | "wellness-supplements"
  | "wellness-supplements-new"
  | "wellness-symptoms"
  | "wellness-emergency"
  | "wellness-health"
  | "wellness-pace"
  | "wellness-points";

// TODO KAN-146: los m?dulos legados todav?a emiten estos identificadores.
// Son entradas compatibles para navigate() y se resuelven en Inicio.
export type NavigationTarget =
  | Screen
  | "book"
  | "hc"
  | "nut"
  | "edu"
  | "infinito"
  | "bt"
  | "health-accessory"
  | "chat"
  | "medical-sources"
  | "avatar"
  | "prog"
  | `program-${ProgramTaskId}`
  | "program-racha"
  | "room"
  | "body"
  // AWA-217: «Peso e IMC» pasó a Salud; la ruta anterior abre Salud.
  | "wellness-weight";

export type Flow = "login" | "onboarding" | "tests" | "app";

export type TabId =
  | Exclude<
      Screen,
      | "protocol"
      | "wellness-goal"
      | "wellness-privacy"
      | "wellness-vitals"
      | "wellness-year"
      | "com"
      | "medications"
      | "wellness-supplements"
      | "wellness-supplements-new"
      | "wellness-symptoms"
      | "wellness-emergency"
      | "wellness-health"
      | "wellness-pace"
      | "wellness-points"
    >
  | "sos";

export type ToastKind = "ok" | "warn" | "err" | "info";

export interface ToastState {
  id: number;
  message: string;
  kind: ToastKind;
}

export interface UserProfile {
  id?: string;
  nombre: string;
  cedula: string;
  dob: string;
  seguro: string;
  poliza: string;
  grupo: string;
  email: string;
  celular: string;
  fam1Nombre: string;
  fam1Parentesco: string;
  fam1Cel: string;
  fam1Email: string;
  fam2Nombre?: string;
  fam2Parentesco?: string;
  fam2Cel?: string;
  fam2Email?: string;
  ciudad?: string;
}

/**
 * Sugerencia de acción emitida por el backend en la respuesta de chat
 * (camelCase, ASP.NET default). v1: solo "appointment".
 */
export interface ChatSuggestion {
  type: string;
  ctaText: string;
  reason?: string | null;
  urgency?: string;
}

/**
 * Imagen adjunta a un turno conversacional (agente-asistente-citas, D3).
 * `base64` viaja en el body del chat (`image_data`), `mimeType` acompaña
 * (`image_mime_type`) y `dataUrl` solo vive en la app para pintar la
 * miniatura/burbuja sin re-decodificar.
 */
export interface ChatImageAttachment {
  base64: string;
  mimeType: string;
  dataUrl: string;
}

export interface ChatMessage {
  id: string;
  role: "bot" | "user" | "alert";
  text: string;
  time: string;
  channel?: "voice" | "text";
  delivery?: "received" | "streaming" | "interrupted" | "failed";
  retryUnavailable?: boolean;
  providerEventId?: number;
  providerResponseId?: string;
  providerLocalId?: string;
  messageId?: string;
  status?: "final" | "provider_final" | "partial" | "interrupted" | "failed";
  revision?: number;
  source?: string | null;
  providerMessageId?: string | null;
  sourceEventId?: number | null;
  voiceSessionId?: string | null;
  voiceSessionClosed?: boolean;
  voiceRuntime?: "vita" | "legacy";
  actions?: import("./utils/vitaActions").VitaAction[];
  /** Thread estable al que pertenece el mensaje (proactive-<id>). */
  threadId?: string;
  /**
   * Id de ejecución del AI Service devuelto con la respuesta del bot.
   * Enlaza el feedback del paciente (Fase 9: `ChatFeedbackAction`).
   * Solo presente en respuestas reales del backend, nunca en fallbacks.
   */
  executionId?: string | null;
  /** CTA adjunto al mensaje del bot (ej. sugerencia de agendar cita). */
  cta?: ChatSuggestion | null;
  /** Imagen adjunta del remitente (solo burbujas user; vista local). */
  image?: { dataUrl: string } | null;
  vitaAttachments?: (import("./services/chat/vita-attachments-service").PendingVitaAttachment & {
    readable?: boolean;
  })[];
  /** Marcador local de adjunto de laboratorio o aviso de indisponibilidad. */
  kind?: "lab-exam" | "lab-exam-pending" | "service-error";
}

export interface Appointment {
  id: string;
  doctor: string;
  role: string;
  when: string;
  mode: string;
  motivo: string;
  seguro: string;
  emoji: string;
  accent: string;
  status: "hoy" | "prox" | "done";
  dateLabel: string;
}

export interface MealItem {
  emoji: string;
  name: string;
  sub: string;
  macros: { c?: string; p?: string; g?: string };
}

export interface Meal {
  id: string;
  emoji: string;
  title: string;
  time: string;
  planKcal: number;
  items: MealItem[];
  carbs: number;
  protein: number;
  fat: number;
  fiber: number;
}

export interface CommunityPost {
  id: string;
  initials: string;
  name: string;
  meta: string;
  badge: string;
  badgeTone: "teal" | "blue" | "gold";
  text: string;
  likes: number;
  comments: number;
  liked: boolean;
  progress?: string;
  photo?: string;
}

export interface Friend {
  initials: string;
  name: string;
  meta: string;
  gradient: string;
}

export type ProgramTaskId =
  "podcast" | "vitals" | "nut" | "ejercicio" | "nutraceutico" | "emocional";

export type ProgramDay = Record<ProgramTaskId, boolean>;
