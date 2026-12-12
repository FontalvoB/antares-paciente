import type { ChatMessage } from "../types";

/** Texto sin espacios sobrantes ni puntos suspensivos de cola (estado de escritura). */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").replace(/(?:…|\.{3})+\s*$/u, "").trim().toLocaleLowerCase();
}

/** Solo puntos o elipsis: marcador de escritura del proveedor, nunca un mensaje. */
export function isVoicePlaceholder(text: string): boolean {
  return /^[\s.…·]*$/u.test(text);
}

// Solo fórmulas de bienvenida completas del proveedor. Una respuesta que
// empieza igual y añade información debe conservarse íntegra.
const greetings = [
  "hola, soy vita.",
  "hola, soy vita. ¿en qué te puedo ayudar hoy?",
  "hola, soy vita. ¿en qué puedo ayudarte hoy?",
  "hola, soy vita. ¿en qué te ayudo hoy?",
  "hey, i'm vita. what can i help you with today?",
  "hi, i'm vita. how can i help you today?",
];

export function voiceGreeting(message: ChatMessage) {
  if (message.role !== "bot") return null;
  const text = normalize(message.text).replaceAll("’", "'");
  if (!text) return null;
  if (/(?:…|\.{3})\s*$/u.test(message.text) || message.status === "partial" ||
      message.delivery === "interrupted" || message.status === "interrupted") {
    if (greetings.some(line => line.startsWith(text))) return "fragment";
  }
  if (!greetings.includes(text)) return null;
  return text.startsWith("hola") ? "es" : "en";
}

// Avisos automáticos de silencio observados en la llamada. Comparar la
// línea completa para no ocultar instrucciones ni respuestas del paciente.
function isWaitingPrompt(message: ChatMessage) {
  if (message.role !== "bot") return false;
  const line = normalize(message.text).replace(/[.\s\p{Extended_Pictographic}\uFE0F]+$/gu, "");
  return /^(?:estoy aquí cuando (?:tengas una pregunta|quieras (?:escribir (?:tu pregunta|algo)|hablar conmigo))|seguiré aquí (?:esperando tu pregunta|cuando tengas una pregunta(?:[.] ¿hay algo en lo que pueda ayudarte\?)?)|cuando tengas una pregunta, estaré lista para ayudarte)$/u.test(line);
}

/** El historial puede reinsertar el saludo del SDK tras el primer turno,
 * incluso en otro idioma. Filtrar solo la presentación, nunca el historial. */
export function collapseVoiceTranscript(messages: readonly ChatMessage[], language: "es" | "en" = "es"): ChatMessage[] {
  const out: ChatMessage[] = [];
  const greeted = new Map<string, number>();
  for (const message of messages) {
    if (isVoicePlaceholder(message.text)) continue;
    const greeting = voiceGreeting(message);
    const thread = message.threadId ?? "";
    if (greeting === "fragment") continue;
    if (greeting) {
      const slot = greeted.get(thread);
      if (slot !== undefined) {
        // Mantener el saludo antes de la pregunta aunque el SDK entregue
        // la versión localizada después de la primera intervención.
        const existing = voiceGreeting(out[slot]);
        if (greeting === language && (existing === "es" || existing === "en") && existing !== language) {
          out[slot] = message;
        }
        continue;
      }
      greeted.set(thread, out.length);
      out.push(message);
      continue;
    }
    const previous = out[out.length - 1];
    if (previous && previous.threadId === message.threadId && isWaitingPrompt(previous) && isWaitingPrompt(message)) continue;
    if (previous && previous.role === message.role && previous.threadId === message.threadId &&
        previous.voiceSessionId === message.voiceSessionId &&
        !(previous.providerResponseId && message.providerResponseId && previous.providerResponseId !== message.providerResponseId)) {
      const before = normalize(previous.text);
      const current = normalize(message.text);
      if (current === before) continue;
      if (current.startsWith(before)) {
        out[out.length - 1] = message;
        continue;
      }
      // Llega un estado más corto tras uno completo (evento tardío): se ignora.
      if (before.startsWith(current)) continue;
    }
    out.push(message);
  }
  return out;
}
