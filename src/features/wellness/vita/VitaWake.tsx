import { useQuickActive } from "./quick-store";
import { wake } from "./dictation";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IonIcon, IonItem, IonLabel, IonToggle } from "@ionic/react";
import { micOutline } from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { getAccessToken } from "../../../utils/authApi";
import { SettingSwitch } from "../../../components/HapticsSetting";
import { setWakeListening, useVitaWakeListening } from "./wake-listening";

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

/**
 * Apagado por defecto (pregunta 6 de la épica). El permiso de micrófono y de
 * reconocimiento se pide solo al encender el interruptor, nunca al abrir la app.
 */
function useWakeToggle() {
  const { key, enabled } = usePreference();
  const { t } = useI18n();
  const { showToast } = useApp();
  const [busy, setBusy] = useState(false);
  const available = Boolean(key) && Capacitor.getPlatform() === "ios";
  const change = async (checked: boolean) => {
    setBusy(true);
    try {
      if (checked) await wake.authorize();
      if (key === "vita.wake." + sessionUserId(getAccessToken())) save(key, checked);
    } catch { showToast(t("Permite el micrófono y el reconocimiento de voz en Ajustes."), "warn"); }
    finally { setBusy(false); }
  };
  return { available, enabled, busy, change };
}

/** Interruptor dentro del panel de Vita. */
export function VitaWakeSetting() {
  const { available, enabled, busy, change } = useWakeToggle();
  const { t } = useI18n();
  if (!available) return null;
  return <IonToggle checked={enabled} disabled={busy}
    onIonChange={event => void change(event.detail.checked)}>{t("Escuchar «Hey Vita» con la app abierta")}</IonToggle>;
}

/**
 * Fila en Perfil › Cuenta y preferencias (AWA-242): donde se buscan los
 * ajustes, junto a WhatsApp, el otro canal de Vita. La descripción enseña
 * dónde se ve que la app escucha.
 */
export function VitaWakeProfileSetting() {
  const { available, enabled, busy, change } = useWakeToggle();
  const { t } = useI18n();
  if (!available) return null;
  return (
    <IonItem detail={false} className="pf-menu-row" data-vita-read="true">
      <span slot="start" className="pf-menu-icon neutral">
        <IonIcon icon={micOutline} aria-hidden="true" />
      </span>
      <IonLabel className="ion-text-wrap">
        <h3>{t("Activar con «Hey Vita»")}</h3>
        <p>{enabled
          ? t("Mientras escucha, Vita muestra un micrófono. Solo con la app abierta.")
          : t("Di «Hey Vita» para hablar sin tocar la pantalla. Solo con la app abierta.")}</p>
      </IonLabel>
      <SettingSwitch slot="end" label={t("Activar con «Hey Vita»")} checked={enabled} disabled={busy}
        onChange={next => void change(next)} />
    </IonItem>
  );
}

export function VitaWakeHost() {
  const { enabled, key } = usePreference();
  const app = useApp();
  const { t, lang } = useI18n();
  const current = useRef({ app, t, enabled, key });
  current.current = { app, t, enabled, key };
  const quick = useQuickActive();
  const listening = useVitaWakeListening();
  const allowed = !quick && enabled && !app.voiceOpen && !app.panicOpen && !app.sosActive;
  useEffect(() => {
    if (!allowed || Capacitor.getPlatform() !== "ios") return;
    let active = true;
    const handle = wake.addListener?.("wakeListening", () => {
      if (active && !document.hidden) setWakeListening(true);
    });
    let timer: number;
    let attempt = 0;
    let failures = 0;
    const eligible = () => active && document.visibilityState === "visible" && current.current.enabled &&
      current.current.key === key && !current.current.app.voiceOpen && !current.current.app.panicOpen && !current.current.app.sosActive;
    const listen = async () => {
      if (!eligible()) return;
      const id = ++attempt;
      const { result } = await wake.listen({ locale: lang === "en" ? "en-US" : "es-CO" }).catch(() => ({ result: "unavailable" }));
      if (!eligible() || id !== attempt) return;
      // Una renovación del reconocedor (cada 50 s) no apaga el indicador: evita
      // parpadeos y que VoiceOver repita el aviso. Pausa, detección o fallo sí.
      if (result !== "renew") setWakeListening(false);
      if (result !== "unavailable") failures = 0;
      if (result === "detected") {
        current.current.app.openVoice();
        current.current.app.minimizeVoice();
      }
      else if (result === "unavailable") {
        if (++failures <= 3) {
          timer = window.setTimeout(listen, 1500 * failures);
          return;
        }
        current.current.app.showToast(current.current.t("La detección local de «Hey Vita» no está disponible."), "warn");
      } else timer = window.setTimeout(listen, result === "paused" ? 1500 : 150);
    };
    const visibility = () => {
      attempt++;
      failures = 0;
      setWakeListening(false);
      window.clearTimeout(timer);
      if (document.hidden) void wake.stop().catch(() => {});
      else void listen();
    };
    document.addEventListener("visibilitychange", visibility);
    void listen();
    return () => {
      active = false;
      void handle?.then(listener => listener.remove()).catch(() => {});
      setWakeListening(false);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      void wake.stop().catch(() => {});
    };
  }, [allowed, key, lang]);
  // Región viva siempre montada: VoiceOver anuncia el cambio, no solo la aparición.
  return <span className="vita-wake-indicator" role="status">
    {allowed && listening ? t("Vita te escucha. Di «Hey Vita» para hablar.") : ""}
  </span>;
}
