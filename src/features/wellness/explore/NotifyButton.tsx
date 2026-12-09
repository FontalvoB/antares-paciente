import { AnimatePresence, motion } from "framer-motion";
import { IonIcon } from "@ionic/react";
import { checkmark, notificationsOutline } from "ionicons/icons";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { selection, success } from "../../../services/haptics";
import type { Capability, CapabilityId } from "./capabilities";
import "./explore.css";

/** Texto accesible de Avisar según el estado. */
export function notifyLabel(t: (key: string, params?: Record<string, string>) => string, capability: Capability, notified: boolean) {
  return notified
    ? t("Te avisaremos cuando {module} esté disponible. Toca para cancelar.", { module: t(capability.title) })
    : t("Avisarme cuando {module} esté disponible", { module: t(capability.title) });
}

/**
 * "Avisar" de un módulo Próximamente (AWA-210, AWA-206). Botón nativo:
 * `aria-pressed` vive en el propio botón (el de Ionic no lo refleja en su
 * sombra al cambiar). Al activarse, la campana pasa a check con el spring
 * `playful` (0.7 · 0.3) y haptic success; con reduced motion, fundido.
 *
 * `compact`: en Explorar, activado queda solo el check (la pastilla se cierra
 * en círculo) para no robar ancho al nombre del módulo.
 */
export function NotifyButton({ capability, notified, onToggle, className = "hm2-notify-pill", compact = false }: {
  capability: Capability;
  notified: boolean;
  onToggle: (id: CapabilityId) => void;
  className?: string;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const { transition } = useMotionPrefs();
  return (
    <button
      type="button"
      className={className}
      data-compact={compact || undefined}
      aria-pressed={notified}
      aria-label={notifyLabel(t, capability, notified)}
      onClick={(event) => {
        event.stopPropagation();
        if (notified) selection();
        else success();
        onToggle(capability.id);
      }}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={notified ? "on" : "off"}
          className="xp-notify-icon"
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.4, rotate: notified ? -30 : 0 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.4 }}
          transition={transition("playful")}
        >
          <IonIcon icon={notified ? checkmark : notificationsOutline} />
        </motion.span>
      </AnimatePresence>
      {!(compact && notified) && <span>{notified ? t("Te avisaremos") : t("Avisar")}</span>}
    </button>
  );
}
