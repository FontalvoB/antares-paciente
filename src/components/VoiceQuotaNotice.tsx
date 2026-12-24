import { IonButton, IonModal } from "@ionic/react";
import { useT } from "../i18n/I18nContext";
import { PerlaOrb } from "./brand/PerlaOrb";

/** Minutos de voz del mes agotados: no es una caída, el chat sigue disponible. */
export function VoiceQuotaNotice({ open, onClose, onUseChat }: {
  open: boolean;
  onClose: () => void;
  onUseChat: () => void;
}) {
  const t = useT();
  return (
    <IonModal isOpen={open} onDidDismiss={onClose} className="voice-modal">
      <div className="overlay overlay-voice">
        <div className="voice-orb vc-orb is-unavailable" aria-hidden="true">
          <PerlaOrb className="voice-orb-visual" size="xl" state="muted" />
        </div>
        <div className="vc-sub vc-sub-wide" role="status">
          {t("Ya usaste tus minutos de voz de este mes. Puedes seguir hablando con Vita por chat, y tus minutos se renuevan el próximo mes.")}
        </div>
        <IonButton expand="block" className="bt vc-use-chat" onClick={onUseChat}>
          {t("Usar chat de texto")}
        </IonButton>
      </div>
    </IonModal>
  );
}
