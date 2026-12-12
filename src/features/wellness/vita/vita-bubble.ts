import type { VitaModuleId } from "./context";

export interface VitaBubbleMessage {
  id: string;
  source: VitaModuleId;
  text: string;
  action?: { prompt: string };
}

type Receive = (message: VitaBubbleMessage) => () => void;
const hosts = new Map<VitaModuleId, Receive>();

/** El host de la visita se registra antes de los efectos de las páginas. */
export function registerBubbleHost(source: VitaModuleId, receive: Receive) {
  hosts.set(source, receive);
  return () => { if (hosts.get(source) === receive) hosts.delete(source); };
}

export const vitaBubble = {
  say(message: VitaBubbleMessage): () => void {
    if (!message.id.trim() || !message.text.trim()) return () => {};
    const proposal = { ...message, text: message.text.trim() };
    const receive = hosts.get(message.source);
    if (receive) return receive(proposal);
    // En la primera visita el ref del pie se resuelve después del primer render.
    let cancel: (() => void) | undefined;
    const timer = window.setTimeout(() => { cancel = hosts.get(message.source)?.(proposal); }, 0);
    return () => { window.clearTimeout(timer); cancel?.(); };
  },
};
