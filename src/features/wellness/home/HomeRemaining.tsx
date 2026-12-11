import { useEffect, useRef } from "react";
import {
  IonAccordion, IonAccordionGroup, IonButton, IonContent, IonIcon, IonItem,
  IonLabel, IonList, IonModal, IonSkeletonText,
} from "@ionic/react";
import { checkboxOutline, checkmark, checkmarkDoneOutline, close, ellipseOutline, listOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import type { HomeToday } from "./home-today";
import { remainingHomeActions } from "./home-remaining-actions";

export function HomeRemainingTrigger({ count, loading = false, expanded, onOpen }: {
  /** Pendientes de hoy; null indica que los pasos no están disponibles. */
  count: number | null;
  loading?: boolean;
  expanded: boolean;
  onOpen: () => void;
}) {
  const { t, lang } = useI18n();
  const trigger = useRef<HTMLIonButtonElement>(null);
  useEffect(() => {
    // Ionic copia aria-expanded al botón interno al hidratar, pero no observa sus cambios.
    trigger.current?.shadowRoot?.querySelector('[part="native"]')?.setAttribute("aria-expanded", String(expanded));
  }, [expanded, loading]);

  if (loading) return <IonSkeletonText animated className="hm2-remaining-skeleton" aria-hidden="true" />;

  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const state = count === null ? "unknown" : count === 0 ? "done" : "pending";
  const visible = count === null ? t("Hoy te queda")
    : count === 0 ? t("Todo listo")
    : count === 1 ? t("Te queda 1") : t("Te quedan {count}", { count: number.format(count) });
  // El nombre accesible empieza por el texto visible y añade contexto.
  const name = state === "unknown" ? undefined : t("{status}: acciones de hoy", { status: visible });

  return (
    <IonButton fill="clear" className="hm2-remaining-trigger" data-remaining-trigger={state}
      ref={trigger} onClick={onOpen} aria-label={name} aria-haspopup="dialog" aria-expanded={expanded}>
      <span className="hm2-remaining-pill">
        <IonIcon icon={state === "done" ? checkmarkDoneOutline : listOutline} aria-hidden="true" />
        <span>{visible}</span>
      </span>
    </IonButton>
  );
}

export function HomeRemaining({
  open, today, exerciseMinutes, unlinked, onClose, onDidDismiss, onOpenStep, onNoPlan,
}: {
  open: boolean;
  today: HomeToday;
  exerciseMinutes: number | null;
  unlinked: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
  onOpenStep: (screen: Screen) => void;
  onNoPlan: () => void;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const actions = remainingHomeActions(today);
  const first = actions?.pending[0];
  const description = actions
    ? actions.pending.length === 0 ? t("No tienes acciones pendientes.")
      : actions.pending.length === 1 ? t("1 acción pendiente")
      : t("{count} acciones pendientes", { count: number.format(actions.pending.length) })
    : today.status === "none" ? t("Tu cuenta no tiene un plan vinculado.")
      : today.paused ? t("Plan en pausa")
      : today.status === "unavailable" ? t("Día del plan no disponible")
      : today.status === "ready" ? t("No pudimos cargar tus pasos de hoy.")
      : null;

  return (
    <IonModal
      className={`hm2-remaining${!actions?.pending.length && !actions?.done.length ? " hm2-remaining-compact" : ""}`}
      isOpen={open}
      breakpoints={[0, 1]}
      initialBreakpoint={1}
      handle
      aria-labelledby="hm2-remaining-title"
      onDidDismiss={onDidDismiss}
    >
      <IonContent className="hm2-remaining-content">
        <div className="hm2-remaining-panel">
          <header className="hm2-remaining-header">
            <div>
              <h2 id="hm2-remaining-title">{t("Hoy te queda")}</h2>
              {description && <p>{description}</p>}
            </div>
            <span className="hm2-remaining-icon"><IonIcon icon={checkboxOutline} aria-hidden="true" /></span>
            <IonButton fill="clear" className="hm2-remaining-close" onClick={onClose} aria-label={t("Cerrar")}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
          </header>

          {today.status === "loading" && (
            <div role="status" aria-label={t("Cargando…")}><IonSkeletonText animated style={{ width: "70%", height: 18 }} /></div>
          )}
          {!!actions?.pending.length && (
            <IonList lines="none" className="hm2-remaining-list">
              {actions.pending.map(({ id, label, screen, art }) => (
                <IonItem button detail={false} key={id} onClick={() => onOpenStep(screen)}>
                  <span slot="start" className="hm2-remaining-art"><img src={art} width={43} height={43} alt="" /></span>
                  <IonLabel>
                    <h3>{t(label)}</h3>
                    {id === "exercise" && exerciseMinutes !== null && <p>{t("{minutes} min", { minutes: number.format(exerciseMinutes) })}</p>}
                  </IonLabel>
                  <IonIcon slot="end" icon={ellipseOutline} aria-hidden="true" />
                </IonItem>
              ))}
            </IonList>
          )}
          {!!actions?.done.length && (
            <IonAccordionGroup className="hm2-remaining-done">
              <IonAccordion value="done">
                <IonItem slot="header" lines="none">
                  <IonLabel>{t("Hecho hoy ({count})", { count: number.format(actions.done.length) })}</IonLabel>
                </IonItem>
                <IonList slot="content" lines="none" className="hm2-remaining-list">
                  {actions.done.map(({ id, label }) => (
                    <IonItem key={id}>
                      <IonIcon slot="start" icon={checkmark} aria-hidden="true" />
                      <IonLabel>{t(label)}</IonLabel>
                    </IonItem>
                  ))}
                </IonList>
              </IonAccordion>
            </IonAccordionGroup>
          )}

          {today.status !== "loading" && (
            <IonButton shape="round" expand="block" className="hm2-remaining-cta"
              onClick={() => today.status === "none" ? onNoPlan() : onOpenStep(first?.screen ?? "protocol")}>
              {today.status === "none" ? t(unlinked ? "Continuar cuestionarios" : "Definir mi objetivo")
                : first ? t("Empezar por: {step}", { step: t(first.label) })
                : t("Abrir protocolo de hoy")}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
