import { IonButton, IonIcon } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";

export type QuickAction = {
  id: "supplements" | "symptoms" | "emergency" | "weight" | "meal";
  icon: string;
  label: string;
  ariaLabel?: string;
  meta?: string;
  tone?: "attention";
  sheet?: boolean;
  disabled?: boolean;
  onOpen: () => void;
};

export function HomeQuickActions({ actions, onSeeAll, motionProps }: {
  actions: readonly [QuickAction, QuickAction, QuickAction, QuickAction];
  onSeeAll: () => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  return (
    <motion.section className="hm2-section hm2-quick-section" aria-labelledby="hm2-quick-title" {...motionProps}>
      <div className="hm2-section-head">
        <h2 id="hm2-quick-title">{t("Para ahora")}</h2>
        <IonButton fill="clear" className="hm2-link-button" data-quick-all onClick={onSeeAll} aria-haspopup="dialog">
          {t("Ver todo")}
        </IonButton>
      </div>
      <ul className="hm2-quick">
        {actions.map((action) => {
          const label = t(action.label);
          const name = action.ariaLabel ? t(action.ariaLabel) : label;
          return (
            <li key={action.id}>
              <IonButton fill="clear" className="hm2-quick-action" data-quick={action.id}
                disabled={action.disabled} aria-haspopup={action.sheet ? "dialog" : undefined}
                aria-label={action.meta ? `${name}. ${action.meta}` : name} onClick={action.onOpen}>
                <span className="hm2-quick-stack">
                  <IonIcon icon={action.icon} className="hm2-quick-icon" aria-hidden="true" />
                  <span className="hm2-quick-label">{label}</span>
                  <span className="hm2-quick-meta" data-tone={action.tone}>{action.meta ?? " "}</span>
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
