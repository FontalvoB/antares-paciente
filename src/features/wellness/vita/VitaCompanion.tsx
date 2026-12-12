import { useEffect, useState } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward, close } from "ionicons/icons";
import { motion } from "framer-motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { markVitaNudgeShown, shouldShowVitaNudge } from "./dock";

/** La pantalla reserva la altura real del mensaje incluso con texto ampliado. */
export function VitaCompanion({ scope, message, onOpen }: {
  scope: string;
  message: string;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!shouldShowVitaNudge(scope)) return;
    const show = () => {
      if (document.hidden || !shouldShowVitaNudge(scope)) return;
      markVitaNudgeShown(scope);
      setVisible(true);
    };
    const id = window.setTimeout(show, 650);
    document.addEventListener("visibilitychange", show);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", show);
    };
  }, [scope]);

  if (!visible) return null;
  return (
    <motion.aside className="vita-companion" aria-label="Vita" aria-live="polite"
      initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
      animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? .15 : .24 }}>
      <IonButton fill="clear" className="vita-companion-message" onClick={onOpen} aria-haspopup="dialog">
        <span><strong>Vita</strong> {message}</span>
        <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
      </IonButton>
      <IonButton fill="clear" aria-label={t("Descartar aviso de Vita")} onClick={(event) => {
        const trigger = event.currentTarget.closest(".patient-layout")
          ?.querySelector<HTMLElement>(".hm2-dock-vita, .vita-home-history");
        setVisible(false);
        trigger?.focus({ preventScroll: true });
      }}>
        <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
      </IonButton>
    </motion.aside>
  );
}
