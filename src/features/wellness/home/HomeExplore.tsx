import { HomeSectionTitle } from "./HomeSectionTitle";
import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonIcon } from "@ionic/react";
import { compassOutline, schoolOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import heartArt from "../../../assets/explore/heart.webp";
import type { Capability, CapabilityId } from "../explore/capabilities";
import { CapabilityArtwork } from "../explore/ExploreSheet";
import { NotifyButton } from "../explore/NotifyButton";

export { NotifyButton };

/** Signos vitales lleva el corazón perlado, como en Accesos: la fila fija solo usa objetos 3D. */
const PINNED_ART: Partial<Record<CapabilityId, string>> = { vitals: heartArt };

/**
 * Rail "Explora" con fotos (AWA-210): disponibles primero, Próximamente al final.
 * Encima, los módulos fijos (AWA-234) en una fila que se ve completa sin deslizar.
 */
export function HomeExploreRail({ pinned = [], items, notify, onOpen, onToggleNotify, cardMotion }: {
  pinned?: readonly Capability[];
  items: readonly Capability[];
  notify: readonly CapabilityId[];
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
  cardMotion?: (index: number) => MotionProps;
}) {
  const { t } = useI18n();
  return (
    <section className="hm2-section hm2-section-discovery" aria-labelledby="hm2-explore-title">
      <div className="hm2-section-head">
        <HomeSectionTitle id="hm2-explore-title" icon={compassOutline}>{t("Explora")}</HomeSectionTitle>
      </div>
      {pinned.length > 0 && (
        <motion.ul className="hm2-explore-pinned" aria-label={t("Accesos de Explora")} {...cardMotion?.(0)}>
          {pinned.map((item) => {
            const art = PINNED_ART[item.id];
            const shown = art ? { ...item, art: { kind: "object" as const, src: art, tint: item.art.tint } } : item;
            return (
              <li key={item.id}>
                <IonButton fill="clear" className="hm2-explore-pinned-action" data-pinned={item.id}
                  aria-label={`${t(item.title)}. ${t(item.description)}`} onClick={() => onOpen(item)}>
                  <span className="hm2-explore-pinned-inner">
                    <CapabilityArtwork capability={shown} size={52} />
                    <span className="hm2-explore-pinned-label">{t(item.title)}</span>
                  </span>
                </IonButton>
              </li>
            );
          })}
        </motion.ul>
      )}
      <ul className="hm2-rail" aria-label={t("Módulos para explorar")}>
        {items.map((item, index) => {
          const upcoming = item.status === "upcoming";
          const notified = notify.includes(item.id);
          return (
            <motion.li key={item.id} className={`hm2-rail-item${upcoming ? " is-upcoming" : ""}`} {...cardMotion?.(index + (pinned.length ? 1 : 0))}>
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
