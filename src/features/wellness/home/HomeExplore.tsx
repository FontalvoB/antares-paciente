import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonIcon, IonItem, IonLabel, IonList, IonNote } from "@ionic/react";
import { checkmark, mailOutline, notificationsOutline, schoolOutline } from "ionicons/icons";
import { LanguageToggle } from "../../../components/LanguageToggle";
import { BottomSheet } from "../../../components/ia";
import { useI18n } from "../../../i18n/I18nContext";
import type { Capability, CapabilityId } from "../explore/capabilities";

/** Texto accesible de Avisar según el estado. */
function notifyLabel(t: (key: string, params?: Record<string, string>) => string, capability: Capability, notified: boolean) {
  return notified
    ? t("Te avisaremos cuando {module} esté disponible. Toca para cancelar.", { module: t(capability.title) })
    : t("Avisarme cuando {module} esté disponible", { module: t(capability.title) });
}

/**
 * Pastilla "Avisar" / "Te avisaremos" de un módulo Próximamente. Botón nativo:
 * `aria-pressed` vive en el propio botón (el de Ionic no lo refleja en su
 * sombra al cambiar).
 */
export function NotifyButton({ capability, notified, onToggle, className = "hm2-notify-pill" }: {
  capability: Capability;
  notified: boolean;
  onToggle: (id: CapabilityId) => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={className}
      aria-pressed={notified}
      aria-label={notifyLabel(t, capability, notified)}
      onClick={(event) => { event.stopPropagation(); onToggle(capability.id); }}
    >
      <IonIcon icon={notified ? checkmark : notificationsOutline} aria-hidden="true" />
      <span>{notified ? t("Te avisaremos") : t("Avisar")}</span>
    </button>
  );
}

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

/** "Ver todo": todas las capacidades del registro, con su estado real. */
export function ExploreSheet({ items, isOpen, onDismiss, onInbox, onNotifications, notify, onOpen, onToggleNotify }: {
  items: readonly Capability[];
  isOpen: boolean;
  onDismiss: () => void;
  /** Bandeja y avisos: antes en la cabecera de Inicio (AWA-210 deja solo SOS). */
  onInbox: () => void;
  onNotifications: () => void;
  notify: readonly CapabilityId[];
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
}) {
  const { t } = useI18n();
  const available = items.filter((item) => item.status === "available");
  const upcoming = items.filter((item) => item.status === "upcoming");
  return (
    <BottomSheet isOpen={isOpen} onDismiss={onDismiss} title={t("Explorar")} detents={["large"]} className="hm2-explore-sheet">
      <IonList lines="full" className="hm2-explore-list" aria-label={t("Disponibles")}>
        {available.map((item) => (
          <IonItem key={item.id} button detail onClick={() => onOpen(item)}>
            <IonLabel className="ion-text-wrap">
              <h3>{t(item.title)}</h3>
              <p>{t(item.description)}</p>
            </IonLabel>
          </IonItem>
        ))}
      </IonList>
      <h3 className="hm2-explore-subtitle">{t("Próximamente")}</h3>
      <IonList lines="full" className="hm2-explore-list" aria-label={t("Próximamente")}>
        {upcoming.map((item) => (
          <IonItem key={item.id}>
            <IonLabel className="ion-text-wrap">
              <h3>{t(item.title)}</h3>
              <p>{t(item.description)}</p>
              <IonNote>{t("Próximamente")}</IonNote>
            </IonLabel>
            <NotifyButton capability={item} notified={notify.includes(item.id)} onToggle={onToggleNotify} />
          </IonItem>
        ))}
      </IonList>
      <h3 className="hm2-explore-subtitle">{t("Tu cuenta")}</h3>
      <IonList lines="full" className="hm2-explore-list" aria-label={t("Tu cuenta")}>
        <IonItem button detail onClick={onInbox}>
          <IonIcon slot="start" icon={mailOutline} aria-hidden="true" />
          <IonLabel>{t("Bandeja")}</IonLabel>
        </IonItem>
        <IonItem button detail onClick={onNotifications}>
          <IonIcon slot="start" icon={notificationsOutline} aria-hidden="true" />
          <IonLabel>{t("Notificaciones")}</IonLabel>
        </IonItem>
      </IonList>
      <LanguageToggle />
    </BottomSheet>
  );
}
