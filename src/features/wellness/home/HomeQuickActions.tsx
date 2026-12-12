import { HomeSectionTitle } from "./HomeSectionTitle";
import { flashOutline } from "ionicons/icons";
import { useEffect, useRef } from "react";
import { IonButton, IonSkeletonText } from "@ionic/react";
import { motion, useReducedMotion, type MotionProps } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";

export type QuickAction = {
  id: "supplements" | "symptoms" | "emergency" | "weight" | "meal";
  /** Ilustración recortada (webp con alfa). Nunca va sobre un disco. */
  art: string;
  label: string;
  ariaLabel?: string;
  meta?: string;
  tone?: "attention";
  disabled?: boolean;
  /** Meta aún cargando: se pinta un esqueleto en su lugar. */
  loading?: boolean;
  onOpen: () => void;
};

export function HomeQuickActions({ actions, onSeeAll, motionProps }: {
  actions: readonly [QuickAction, QuickAction, QuickAction, QuickAction];
  onSeeAll: () => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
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
                aria-label={action.meta ? `${name}. ${action.meta}` : name}
                onClick={action.onOpen}
              >
                <span className="hm2-quick-inner">
                  <img className="hm2-quick-art" aria-hidden="true" src={action.art} alt=""
                    width={72} height={72} decoding="async" draggable={false} />
                  <span className="hm2-quick-label">{label}</span>
                  {action.loading
                    ? <IonSkeletonText animated={!reducedMotion} className="hm2-quick-meta-skeleton" />
                    : action.meta && <span className="hm2-quick-meta" data-tone={action.tone}>{action.meta}</span>}
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
