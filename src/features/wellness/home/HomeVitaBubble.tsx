import { useRef } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { motion, useIsPresent } from "framer-motion";
import { closeOutline } from "ionicons/icons";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";

// El borde superior queda por encima del final de la fila para conservar la colita.
const SLOT_OVERLAP = 46;

export function HomeVitaBubble({ text, action, live, expanded, onOpen, onDismiss, onHold }: {
  text: string;
  action?: string;
  live: boolean;
  expanded: boolean;
  onOpen: () => void;
  onDismiss?: () => void;
  onHold: (on: boolean) => void;
}) {
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const transition = { duration: reducedMotion ? 0 : 0.2, ease: "easeInOut" } as const;
  const present = useIsPresent();
  const hovered = useRef(false);
  const focused = useRef(false);
  const dragged = useRef(false);
  return (
    <motion.div className="hm2-bubble-slot"
      style={{ marginBlockStart: -SLOT_OVERLAP }}
      initial={reducedMotion ? false : { height: SLOT_OVERLAP }}
      animate={{ height: "auto" }}
      exit={{ height: SLOT_OVERLAP }}
      transition={transition}>
      <motion.div className="hm2-bubble" data-live={live || undefined} inert={!present}
        drag={onDismiss ? "x" : false} dragSnapToOrigin dragElastic={0.5} dragMomentum={false}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={(_, { offset, velocity }) => {
          if (Math.abs(offset.x) > 88 || Math.abs(velocity.x) > 600) onDismiss?.();
        }}
        onPointerEnter={(event) => { if (event.pointerType !== "touch") { hovered.current = true; onHold(true); } }}
        onPointerLeave={() => { hovered.current = false; onHold(focused.current); }}
        onFocus={() => { focused.current = true; onHold(true); }}
        onBlur={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node)) return;
          focused.current = false;
          onHold(hovered.current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && onDismiss) { event.stopPropagation(); onDismiss(); }
        }}
        initial={reducedMotion ? false : { opacity: 0, scale: 0.6, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: -4 }}
        transition={transition}>
        <div className="hm2-bubble-body">
          <button type="button" className="hm2-bubble-main" aria-haspopup="dialog" aria-expanded={expanded}
            aria-label={`${t("Vita: {text}", { text })}. ${action ?? t("Abrir Vita")}`}
            onPointerDown={() => { dragged.current = false; }}
            onClick={(event) => {
              const skip = dragged.current && event.detail !== 0;
              dragged.current = false;
              if (skip) { event.preventDefault(); return; }
              onOpen();
            }}>
            <span className="hm2-bubble-name">{t("Vita")}</span>
            <span className="hm2-bubble-text">{text}</span>
            {action && <span className="hm2-bubble-action">{action}</span>}
          </button>
          {onDismiss && (
            <IonButton fill="clear" className="hm2-bubble-close" onClick={onDismiss} aria-label={t("Descartar aviso")}>
              <IonIcon slot="icon-only" icon={closeOutline} aria-hidden="true" />
            </IonButton>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
