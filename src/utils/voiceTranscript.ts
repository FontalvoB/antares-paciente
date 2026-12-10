import type { ChatMessage } from "../types";

/** Texto sin espacios sobrantes ni puntos suspensivos de cola (estado de escritura). */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").replace(/(?:…|\.{3})+\s*$/u, "").trim().toLocaleLowerCase();
}

/** Solo puntos o elipsis: marcador de escritura del proveedor, nunca un mensaje. */
function isPlaceholder(text: string): boolean {
  return /^[\s.…·]*$/u.test(text);
}

/**
 * AWA-202: un mensaje de voz = una burbuja. El SDK de voz puede entregar los
 * estados intermedios de una misma respuesta con `event_id` distintos (sin
 * `response_id`), y el historial remoto puede repetir el mismo texto. Esta
 * función, pura, colapsa la transcripción para pintarla:
 * - descarta marcadores vacíos o de solo «…»;
 * - si un mensaje es prefijo del siguiente del mismo rol (streaming parcial),
 *   se queda solo el más completo;
 * - descarta repeticiones exactas consecutivas del mismo rol.
 * No reordena ni modifica los mensajes que conserva.
 */
export function collapseVoiceTranscript(messages: readonly ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const message of messages) {
    if (isPlaceholder(message.text)) continue;
    const previous = out[out.length - 1];
    if (previous && previous.role === message.role) {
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
