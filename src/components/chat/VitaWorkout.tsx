import { useEffect, useRef, useState } from "react";
import { IonButton } from "@ionic/react";
import { useApp } from "../../context/AppContext";
import { useI18n } from "../../i18n/I18nContext";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { resolveVitaWorkout, setVitaWorkout } from "../../services/chat/vita-workout";

export function VitaWorkout({ reference, channel, onNavigate }: {
  reference: string; channel: "chat" | "voice"; onNavigate?: () => void;
}) {
  const { t, lang } = useI18n();
  const { navigate } = useApp();
  const [state, setState] = useState<"idle" | "busy" | "unavailable">("idle");
  const request = useRef<AbortController | null>(null);
  const owner = sessionUserId(getAccessToken());
  useEffect(() => () => request.current?.abort(), [owner, reference]);
  const open = async () => {
    if (request.current) return;
    const active = new AbortController();
    request.current = active;
    setState("busy");
    const session = await resolveVitaWorkout(reference, channel, { owner, signal: active.signal, language: lang }).catch(() => null);
    request.current = null;
    if (active.signal.aborted) return;
    if (!session || sessionUserId(getAccessToken()) !== owner) {
      setState("unavailable");
      return;
    }
    setState("idle");
    setVitaWorkout(session);
    onNavigate?.();
    navigate("wellness-exercise");
  };
  return <div className="vita-action-controls">
    {state === "unavailable" && <p role="status">{t("No pude verificar esta sesión. Vuelve a intentarlo o pide la rutina de hoy a Vita.")}</p>}
    <IonButton fill="outline" disabled={state === "busy"} onClick={() => void open()}>
      {state === "busy" ? t("Comprobando…") : state === "unavailable" ? t("Reintentar") : t("Ver sesión guiada")}
    </IonButton>
  </div>;
}
