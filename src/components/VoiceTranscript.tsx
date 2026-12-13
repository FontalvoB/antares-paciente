import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { isVoicePlaceholder } from "../utils/voiceTranscript";

/** Un acumulador por llamada. Los parciales no entran en el historial ni
 * disparan renders del SDK, del orbe o del resto del panel. */
export function createVoiceTranscript() {
  const listeners = new Set<() => void>();
  let frame = 0;
  let pending = "";
  let visible = "";
  let source: "audio" | "text" | undefined;
  let response: string | undefined;
  let accepting = true;
  const retired = new Set<string>();
  function flush() {
    frame = 0;
    if (visible === pending) return;
    visible = pending;
    listeners.forEach(listener => listener());
  }
  function append(text: string) {
    pending = (pending + text).slice(-4096);
    if (!frame) frame = requestAnimationFrame(flush);
  }
  function reset(next: boolean) {
    if (frame) cancelAnimationFrame(frame);
    if (response) retired.add(response);
    accepting = next;
    source = response = undefined;
    pending = "";
    flush();
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    read: () => visible,
    userTurn: () => reset(true),
    end: () => reset(false),
    text(part: { type: "start" | "delta" | "stop"; text: string; response_id?: string }) {
      if (!accepting || source === "audio" || part.type === "stop") return;
      if (part.response_id && (retired.has(part.response_id) || (response && response !== part.response_id))) return;
      response ??= part.response_id;
      if (!part.text) return;
      source = "text";
      append(part.text);
    },
    audio(chars: string[]) {
      if (!accepting || source === "text" || !chars.length) return;
      source = "audio";
      append(chars.join(""));
    },
  };
}

export type Transcript = ReturnType<typeof createVoiceTranscript>;
const empty = () => "";
const idle = () => () => {};

export function VoiceTranscript({ stream, line, placeholder }: {
  stream?: Transcript; line: string; placeholder: string;
}) {
  const partial = useSyncExternalStore(stream?.subscribe ?? idle, stream?.read ?? empty);
  const element = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const node = element.current;
    if (node && pinned.current) node.scrollTop = node.scrollHeight;
  }, [partial, line]);
  const content = partial || line;
  return <div className="vc-transcript" ref={element} aria-live={partial ? "off" : "polite"}
    onScroll={({ currentTarget: node }) => {
      pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 8;
    }}>
    {isVoicePlaceholder(content) ? placeholder : content}
  </div>;
}
