import { HomeSectionTitle } from "./HomeSectionTitle";
import { flashOutline } from "ionicons/icons";
import { useEffect, useRef } from "react";
import { IonButton } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";

export type QuickAction = {
  id: "supplements" | "symptoms" | "pace" | "weight" | "meal";
  /** Ilustración recortada (webp con alfa). Nunca va sobre un disco. */
  art: string;
  label: string;
  ariaLabel?: string;
  statusText?: string;
  attention?: boolean;
  disabled?: boolean;
  /** El acceso abre una hoja sobre Inicio en vez de otra pantalla. */
  opensDialog?: boolean;
  /** Indica al lector que el acceso se está preparando. */
  loading?: boolean;
  onOpen: () => void;
};

export function HomeQuickActions({ actions, onSeeAll, motionProps }: {
  actions: readonly [QuickAction, QuickAction, QuickAction, QuickAction];
  onSeeAll: () => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  const grid = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Ionic hereda estos atributos al hidratar, pero no observa los cambios de estado.
    for (const { id, loading } of actions) {
      const native = grid.current?.querySelector(`[data-quick="${id}"]`)?.shadowRoot?.querySelector('[part="native"]');
      if (loading) native?.setAttribute("aria-busy", "true");
      else native?.removeAttribute("aria-busy");
    }
  }, [actions]);

  return (
    <motion.section className="hm2-section hm2-quick-section" aria-labelledby="hm2-quick-title" {...motionProps}>
      <div className="hm2-section-head">
        <HomeSectionTitle id="hm2-quick-title" icon={flashOutline}>{t("Para ahora")}</HomeSectionTitle>
        <IonButton fill="clear" className="hm2-link-button" data-quick-all onClick={onSeeAll} aria-haspopup="dialog">
          {t("Ver todo")}
        </IonButton>
      </div>
      <ul className="hm2-quick" ref={grid}>
        {actions.map((action) => {
          const label = t(action.label);
          const name = action.ariaLabel ? t(action.ariaLabel) : label;
          return (
            <li key={action.id}>
              <IonButton
                fill="clear"
                className="hm2-quick-action"
                data-quick={action.id}
                disabled={action.disabled}
                aria-busy={action.loading || undefined}
                aria-haspopup={action.opensDialog ? "dialog" : undefined}
                aria-label={action.statusText ? `${name}. ${action.statusText}` : name}
                onClick={action.onOpen}
              >
                <span className="hm2-quick-inner">
                  <span className="hm2-quick-icon" aria-hidden="true" data-attention={action.attention || undefined}>
                    <img className="hm2-quick-art" aria-hidden="true" src={action.art} alt=""
                      width={72} height={72} decoding="async" draggable={false} />
                  </span>
                  <span className="hm2-quick-label">{label}</span>
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
