import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonIcon } from "@ionic/react";
import { schoolOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { Capability, CapabilityId } from "../explore/capabilities";
import { NotifyButton } from "../explore/NotifyButton";

export { NotifyButton };

/** Rail "Explora" con fotos (AWA-210): disponibles primero, Próximamente al final. */
export function HomeExploreRail({ items, notify, onOpen, onToggleNotify, onSeeAll, cardMotion }: {
  items: readonly Capability[];
  notify: readonly CapabilityId[];
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
  onSeeAll: () => void;
  cardMotion?: (index: number) => MotionProps;
}) {
  const { t } = useI18n();
  return (
    <section className="hm2-section" aria-labelledby="hm2-explore-title">
      <div className="hm2-section-head">
        <h2 id="hm2-explore-title">{t("Explora")}</h2>
        <IonButton fill="clear" className="hm2-link-button" onClick={onSeeAll} aria-haspopup="dialog">{t("Ver todo")}</IonButton>
      </div>
      <ul className="hm2-rail" aria-label={t("Módulos para explorar")}>
        {items.map((item, index) => {
          const upcoming = item.status === "upcoming";
          const notified = notify.includes(item.id);
          return (
            <motion.li key={item.id} className={`hm2-rail-item${upcoming ? " is-upcoming" : ""}`} {...cardMotion?.(index)}>
              <article className="hm2-rail-card">
                <div className="hm2-rail-photo">
                  {item.photo
                    ? <img src={item.photo} alt="" width={148} height={104} loading={index > 1 ? "lazy" : "eager"} decoding="async" draggable={false} />
                    : <span className="hm2-rail-placeholder" aria-hidden="true"><IonIcon icon={schoolOutline} /></span>}
                </div>
                <div className="hm2-rail-copy">
                  <h3>{t(item.title)}</h3>
                  {upcoming
                    ? <p className="hm2-rail-soon">{t("Próximamente")}</p>
                    : <p>{item.detail ? t(item.detail.text, item.detail.params) : t(item.description)}</p>}
                </div>
                {upcoming ? (
                  <NotifyButton capability={item} notified={notified} onToggle={onToggleNotify} className="hm2-rail-notify" />
                ) : (
                  <IonButton fill="clear" className="hm2-card-hit" onClick={() => onOpen(item)} aria-label={`${t(item.title)}. ${item.detail ? t(item.detail.text, item.detail.params) : t(item.description)}`} />
                )}
              </article>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
