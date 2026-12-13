import { useEffect, useRef, useState } from "react";
import { IonAlert, IonButton, IonSkeletonText } from "@ionic/react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { changeVitaPush, readVitaPreferences, type VitaPreferences } from "../../../services/chat/vita-proactive";
import { registerForPush } from "../../../utils/pushNotifications";
import { readWellnessConsent, saveWellnessConsent, wellnessPrivacyActor } from "../privacy/privacy-consent-store";

export function VitaPushPreference() {
  const { t, lang } = useI18n();
  const { user, navigate } = useApp();
  const actor = wellnessPrivacyActor(user);
  const [prefs, setPrefs] = useState<VitaPreferences>();
  const [failed, setFailed] = useState(false);
  const [retry, refresh] = useState(0);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const active = prefs?.enabled && prefs.channels.push;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    setBusy(false);
    setError("");
    readVitaPreferences(controller.signal).then(value => {
      if (!controller.signal.aborted) setPrefs(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [actor, retry]);

  async function update(enable: boolean) {
    const signal = request.current?.signal;
    if (!prefs || !signal || signal.aborted || busy) return;
    setBusy(true);
    setError("");
    try {
      if (enable) {
        if (!Capacitor.isNativePlatform()) return setError(t("Activa los avisos desde la app móvil."));
        let permission = await PushNotifications.checkPermissions();
        if (signal.aborted) return;
        if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale")
          permission = await PushNotifications.requestPermissions();
        if (signal.aborted) return;
        if (permission.receive !== "granted") return setError(t("Permite las notificaciones en Ajustes para recibir avisos."));
        if (!readWellnessConsent("notifications", actor)) saveWellnessConsent("notifications", actor, true);
        await registerForPush({ language: lang, onOpenHome: () => navigate("home") });
        if (signal.aborted) return;
      }
      const saved = await changeVitaPush(prefs, enable, signal);
      if (!signal.aborted) setPrefs(saved);
    } catch {
      if (!signal.aborted) setError(t("No se pudo guardar el cambio. Inténtalo de nuevo."));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="wn-card" aria-labelledby="wn-vita">
      <h2 className="wn-card-heading" id="wn-vita">{t("Vita me puede escribir")}</h2>
      {prefs ? <>
        <p>{active ? t("Recibirás mensajes de Vita sobre tu plan.") : t("Los avisos de Vita están desactivados.")}</p>
        {active || prefs.currentConsentVersion === "vita-proactive-v1" ?
          <IonButton disabled={busy} fill="clear" onClick={() => active ? void update(false) : setConfirm(true)}>
            {active ? t("Desactivar avisos de Vita") : t("Activar avisos de Vita")}
          </IonButton> : <p>{t("Actualiza la app para activar estos avisos.")}</p>}
      </> : failed ? <IonButton fill="clear" onClick={() => refresh(retry + 1)}>{t("Reintentar")}</IonButton>
        : <IonSkeletonText animated aria-label={t("Cargando…")} />}
      {failed && <p role="alert">{t("No se pudo consultar el permiso de Vita.")}</p>}
      {error && <p role="alert">{error}</p>}
      <IonAlert isOpen={confirm} onDidDismiss={() => setConfirm(false)}
        header={t("Vita me puede escribir")}
        message={t("Vita usará tu progreso para enviarte avisos de tu plan. Agentic Wellness AI guardará un identificador del dispositivo. Los avisos pueden verse en la pantalla bloqueada. Puedes desactivarlos aquí.")}
        buttons={[{ text: t("Cancelar"), role: "cancel" }, { text: t("Permitir avisos"), handler: () => { void update(true); } }]} />
    </section>
  );
}
