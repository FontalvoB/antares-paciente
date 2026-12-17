import { HomeSectionTitle } from "./HomeSectionTitle";
import { useEffect, useRef } from "react";
import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward, compassOutline, schoolOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { Capability, CapabilityId } from "../explore/capabilities";
import { NotifyButton } from "../explore/NotifyButton";
import type { HomeModule } from "./home-modules";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";

export { NotifyButton };

/**
 * Explora de Inicio (HOME-EXPLORA): encabezado con «Ver todo ›», rejilla de
 * módulos en 3 columnas y, debajo, lo que llega pronto en tarjetas grandes con Avisar.
 * Cada módulo es su propia tarjeta-imagen (EXPLORA-CARDS): el objeto perlado llena
 * un cuadrado con el tinte de su acento y el nombre va debajo, fuera de la tarjeta.
 */
export function HomeExplore({ modules, upcoming, notify, onSeeAll, onToggleNotify, cardMotion }: {
  modules: readonly HomeModule[];
  upcoming: readonly Capability[];
  notify: readonly CapabilityId[];
  onSeeAll: () => void;
  onToggleNotify: (id: CapabilityId) => void;
  cardMotion?: (index: number) => MotionProps;
}) {
  const { t } = useI18n();
  const grid = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Ionic hereda estos atributos al hidratar, pero no observa los cambios de estado.
    for (const { id, loading } of modules) {
      const native = grid.current?.querySelector(`[data-module="${id}"] ion-button`)?.shadowRoot?.querySelector('[part="native"]');
      if (loading) native?.setAttribute("aria-busy", "true");
      else native?.removeAttribute("aria-busy");
    }
  }, [modules]);

  return (
    <section className="hm2-section hm2-section-discovery" aria-labelledby="hm2-explore-title">
      <div className="hm2-section-head">
        <HomeSectionTitle id="hm2-explore-title" icon={compassOutline}>{t("Explora")}</HomeSectionTitle>
        <IonButton fill="clear" className="hm2-link-button hm2-see-all" data-explore-all onClick={onSeeAll}
          aria-label={t("Ver todo en Explorar")} aria-haspopup="dialog">
          {t("Ver todo")}
          <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
        </IonButton>
      </div>
      <motion.ul className="hm2-modules" ref={grid} aria-label={t("Módulos para explorar")} {...cardMotion?.(0)}>
        {modules.map((item) => (
          <li key={item.id} data-module={item.id}>
            <IonButton fill="clear" className="hm2-module" data-quick={item.quick}
              disabled={item.disabled} aria-busy={item.loading || undefined} aria-label={item.name} onClick={item.onOpen}>
              <span className="hm2-module-inner">
                <span className="hm2-module-card" data-accent={MODULE_MARKS[item.id].accent} aria-hidden="true">
                  <img className="hm2-module-art" src={item.art} alt="" aria-hidden="true"
                    width={80} height={80} decoding="async" draggable={false} />
                </span>
                <span className="hm2-module-label">{t(item.label)}</span>
              </span>
            </IonButton>
          </li>
        ))}
      </motion.ul>
      {upcoming.length > 0 && (
        <div className="hm2-soon">
          <h3 id="hm2-soon-title" className="hm2-soon-title">{t("Próximamente")}</h3>
          <ul className="hm2-rail" aria-labelledby="hm2-soon-title">
            {upcoming.map((item, index) => {
              const photo = item.photo ?? (item.art.kind === "icon" ? undefined : item.art.src);
              return (
                <motion.li key={item.id} className="hm2-rail-item is-upcoming" {...cardMotion?.(index + 1)}>
                  <article className="hm2-rail-card hm2-soon-card" aria-label={t(item.title)}>
                    <div className={`hm2-rail-photo${item.photo ? "" : " is-object"}`}>
                      {photo
                        ? <img src={photo} alt="" width={148} height={104} loading={index > 1 ? "lazy" : "eager"} decoding="async" draggable={false} />
                        : <span className="hm2-rail-placeholder" aria-hidden="true"><IonIcon icon={schoolOutline} /></span>}
                    </div>
                    <div className="hm2-rail-copy">
                      <h4>{t(item.title)}</h4>
                      <p>{t(item.description)}</p>
                    </div>
                    <NotifyButton capability={item} notified={notify.includes(item.id)} onToggle={onToggleNotify} className="hm2-rail-notify" />
                  </article>
                </motion.li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
