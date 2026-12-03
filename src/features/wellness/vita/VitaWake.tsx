import { Capacitor, registerPlugin } from "@capacitor/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IonToggle } from "@ionic/react";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { getAccessToken } from "../../../utils/authApi";

const wake = registerPlugin<{
  authorize(): Promise<void>;
  listen(options: { locale: string }): Promise<{ result: "paused" | "detected" | "unavailable" | "renew" }>;
  stop(): Promise<void>;
}>("VitaWake");
const preferences = new EventTarget();
const subscribe = (listener: () => void) => {
  preferences.addEventListener("change", listener);
  return () => preferences.removeEventListener("change", listener);
};
function usePreference() {
  const owner = sessionUserId(getAccessToken());
  const key = owner ? "vita.wake." + owner : "";
  const enabled = useSyncExternalStore(subscribe, () => Boolean(key && localStorage.getItem(key) === "1"));
  return { key, enabled };
}
function save(key: string, enabled: boolean) {
  if (!key) return;
  if (enabled) localStorage.setItem(key, "1"); else localStorage.removeItem(key);
  preferences.dispatchEvent(new Event("change"));
}
export function VitaWakeSetting() {
  const { key, enabled } = usePreference();
  const { t } = useI18n();
  const { showToast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!key || Capacitor.getPlatform() !== "ios") return null;
  return <IonToggle checked={enabled} disabled={busy} onIonChange={async event => {
    const checked = event.detail.checked;
    setBusy(true);
    try {
      if (checked) await wake.authorize();
      if (key === "vita.wake." + sessionUserId(getAccessToken())) save(key, checked);
    } catch { showToast(t("Permite el micrófono y el reconocimiento de voz en Ajustes."), "warn"); }
    finally { setBusy(false); }
  }}>{t("Escuchar «Hey Vita» con la app abierta")}</IonToggle>;
}

export function VitaWakeHost() {
  const { enabled, key } = usePreference();
  const app = useApp();
  const { t, lang } = useI18n();
  const current = useRef({ app, t, enabled, key });
  current.current = { app, t, enabled, key };
  const allowed = enabled && !app.voiceOpen && !app.panicOpen && !app.sosActive;
  useEffect(() => {
    if (!allowed || Capacitor.getPlatform() !== "ios") return;
    let active = true;
    let timer: number;
    let attempt = 0;
    const eligible = () => active && document.visibilityState === "visible" && current.current.enabled &&
      current.current.key === key && !current.current.app.voiceOpen && !current.current.app.panicOpen && !current.current.app.sosActive;
    const listen = async () => {
      if (!eligible()) return;
      const id = ++attempt;
      const { result } = await wake.listen({ locale: lang === "en" ? "en-US" : "es-CO" }).catch(() => ({ result: "unavailable" }));
      if (!eligible() || id !== attempt) return;
      if (result === "detected") {
        current.current.app.openVoice();
        current.current.app.minimizeVoice();
      }
      else if (result === "unavailable") {
        save(key, false);
        current.current.app.showToast(current.current.t("La detección local de «Hey Vita» no está disponible."), "warn");
      } else timer = window.setTimeout(listen, result === "paused" ? 1500 : 150);
    };
    const visibility = () => {
      attempt++;
      window.clearTimeout(timer);
      if (document.hidden) void wake.stop().catch(() => {});
      else void listen();
    };
    document.addEventListener("visibilitychange", visibility);
    void listen();
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      void wake.stop().catch(() => {});
    };
  }, [allowed, key, lang]);
  return null;
}
