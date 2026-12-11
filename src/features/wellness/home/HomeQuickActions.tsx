import { useEffect, useRef } from "react";
import { IonButton, IonSkeletonText } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";

export type QuickActionTint = "aqua" | "iris" | "peach" | "violet";

export type QuickAction = {
  id: "supplements" | "symptoms" | "emergency" | "weight" | "meal";
  /** Ilustración recortada (webp con alfa). Nunca va sobre un disco. */
  art: string;
  tint: QuickActionTint;
  label: string;
  ariaLabel?: string;
  meta?: string;
  tone?: "attention";
  sheet?: boolean;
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
  const grid = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Ionic hereda estos atributos al hidratar, pero no observa los cambios de estado.
    for (const { id, loading, sheet } of actions) {
      const native = grid.current?.querySelector(`[data-quick="${id}"]`)?.shadowRoot?.querySelector('[part="native"]');
      if (loading) native?.setAttribute("aria-busy", "true");
      else native?.removeAttribute("aria-busy");
      if (sheet) native?.setAttribute("aria-haspopup", "dialog");
      else native?.removeAttribute("aria-haspopup");
    }
  }, [actions]);

  return (
    <motion.section className="hm2-section hm2-quick-section" aria-labelledby="hm2-quick-title" {...motionProps}>
      <div className="hm2-section-head">
        <h2 id="hm2-quick-title">{t("Para ahora")}</h2>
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
                className={`hm2-quick-action hm2-tile hm2-tile-${action.tint}`}
                data-quick={action.id}
                disabled={action.disabled}
                aria-busy={action.loading || undefined}
                aria-haspopup={action.sheet ? "dialog" : undefined}
                aria-label={action.meta ? `${name}. ${action.meta}` : name}
                onClick={action.onOpen}
              >
                <span className="hm2-tile-inner">
                  <span className="hm2-tile-copy">
                    <span className="hm2-tile-label">{label}</span>
                    {action.loading
                      ? <IonSkeletonText animated className="hm2-tile-meta-skeleton" />
                      : <span className="hm2-tile-meta" data-tone={action.tone}>{action.meta ?? " "}</span>}
                  </span>
                  <span className="hm2-tile-art" aria-hidden="true">
                    <img src={action.art} alt="" width={64} height={64} decoding="async" draggable={false} />
                  </span>
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
