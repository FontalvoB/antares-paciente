import { IonButton, IonIcon } from "@ionic/react";
import {
  calendarOutline,
  chevronForward,
  cloudOfflineOutline,
  lockClosedOutline,
  pauseCircleOutline,
  refreshOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { MOTOR_PLAN_STATE } from "../calendar/motor-plan-api";
import { CONTENT_REVIEW_NOTICE, MOTOR_DAY_REFRESH } from "../calendar/useMotorDay";

/** Esqueleto del héroe y de la lista mientras llega el plan. */
export function ExerciseSkeleton() {
  const { t } = useI18n();
  return (
    <div className="ex-skeleton" role="status" aria-label={t("Cargando tu sesión")}>
      <div className="ex-skel ex-skel-hero" />
      <div className="ex-skel ex-skel-week" />
      <div className="ex-skel ex-skel-card" />
      <div className="ex-skel ex-skel-card" />
    </div>
  );
}

export type ExerciseUnavailable = "error" | "unlinked" | "locked" | "review" | "paused" | "empty";

/**
 * Cuando no hay sesión que mostrar: qué pasó y qué hacer, siempre con una
 * acción (reintentar o hablar con Vita). Nunca un spinner ni una frase suelta.
 */
export function ExerciseState({ kind, onAsk }: { kind: ExerciseUnavailable; onAsk: () => void }) {
  const { t } = useI18n();
  const content = {
    error: {
      icon: cloudOfflineOutline,
      title: t("No pudimos cargar tu sesión"),
      text: t("Revisa tu conexión y vuelve a intentarlo."),
    },
    unlinked: {
      icon: calendarOutline,
      title: t("Aún no tienes un plan de ejercicio"),
      text: t("Tu equipo lo activa al empezar el programa. Mientras tanto, Vita puede sugerirte cómo moverte hoy."),
    },
    locked: {
      icon: lockClosedOutline,
      title: t(MOTOR_PLAN_STATE.locked),
      text: t("Tu equipo lo está revisando. Mientras tanto, muévete suave a tu ritmo."),
    },
    review: {
      icon: lockClosedOutline,
      title: t(CONTENT_REVIEW_NOTICE),
      text: t("Tu equipo lo está revisando. Mientras tanto, muévete suave a tu ritmo."),
    },
    paused: {
      icon: pauseCircleOutline,
      title: t(MOTOR_PLAN_STATE.paused),
      text: t("Tu equipo pausó el plan por ahora. Vuelve aquí cuando lo reactive."),
    },
    empty: {
      icon: calendarOutline,
      title: t("Hoy no hay sesión en tu plan"),
      text: t("Descansa o camina a tu ritmo. Mañana vuelve tu sesión."),
    },
  }[kind];
  return (
    <section className="ex-state" role={kind === "error" ? "alert" : "status"}>
      <span className="ex-state-icon" aria-hidden="true">
        <IonIcon icon={content.icon} />
      </span>
      <h1 className="ex-state-title">{content.title}</h1>
      <p className="ex-state-text">{content.text}</p>
      {kind === "error" ? (
        <IonButton
          expand="block"
          className="ex-primary"
          onClick={() => window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))}
        >
          <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
          {t("Reintentar")}
        </IonButton>
      ) : (
        <IonButton fill="clear" className="ex-link" aria-haspopup="dialog" onClick={onAsk}>
          {t("Pregúntale a Vita")}
          <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
        </IonButton>
      )}
    </section>
  );
}

/** Sin conexión: la sesión guardada sigue disponible. */
export function OfflineNotice() {
  const { t } = useI18n();
  return (
    <p className="ex-notice" role="status">
      <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
      <span>
        <strong>{t("Sin conexión")}</strong> {t("Ves la última sesión guardada. Se actualiza sola al volver la conexión.")}
      </span>
    </p>
  );
}
