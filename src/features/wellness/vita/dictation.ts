import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { SPEECH_LOCALES, type SpeechLang } from "../../../hooks/useSpeechAssistant";

interface LocalSpeech {
  authorize(): Promise<void>;
  listen(options: { locale: string; dictate?: boolean }): Promise<{ result: string }>;
  stop(): Promise<void>;
  addListener(event: "wakeListening", callback: () => void): Promise<PluginListenerHandle>;
  addListener(event: "dictation", callback: (event: { text: string }) => void): Promise<PluginListenerHandle>;
}

export const wake = registerPlugin<LocalSpeech>("VitaWake");

export function startDictation(lang: SpeechLang, update: (text: string) => void, finish: () => void, fail: () => void) {
  const speech = wake;
  let active = true;
  let started = false;
  let handle: PluginListenerHandle | undefined;
  void (async () => {
    await speech.authorize();
    if (!active) return;
    handle = await speech.addListener("dictation", ({ text }) => { if (active) update(text); });
    if (!active) { await handle.remove(); return; }
    started = true;
    const { result } = await speech.listen({ locale: SPEECH_LOCALES[lang], dictate: true });
    started = false;
    if (active) {
      if (result === "unavailable") fail();
      else finish();
    }
  })().catch(() => { if (active) fail(); });
  return () => {
    active = false;
    if (started) void speech.stop().catch(() => {});
    void handle?.remove().catch(() => {});
  };
}
