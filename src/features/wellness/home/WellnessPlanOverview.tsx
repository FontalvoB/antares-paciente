import { IonButton, IonIcon, IonProgressBar } from "@ionic/react";
import {
  arrowForward,
  barbellOutline,
  barChartOutline,
  checkmark,
  clipboardOutline,
  chevronForward,
  flagOutline,
  leafOutline,
  medkitOutline,
  moonOutline,
  notificationsOutline,
  peopleOutline,
  restaurantOutline,
  trophyOutline,
} from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import type { WellnessHomeData } from "../state/wellness-home-store";
import nutritionPhoto from "../../../assets/home/shortcut-nutrition.webp";
import medicationsPhoto from "../../../assets/home/shortcut-medications.webp";
import communityPhoto from "../../../assets/modules/comunidad.webp";
import sosPhoto from "../../../assets/quick-access/shortcut-sos.webp";
import { GOAL_LABEL } from "./useWellnessOverview";

/**
 * Resumen del plan que comparten Inicio y la pantalla "Tu Plan de Bienestar":
 * tarjeta del plan, progreso del año y los cuatro módulos de acceso rápido.
 */
export function WellnessPlanOverview({
  data,
  day,
  motorReady,
  statusLabel,
  cardLabel,
}: {
  data: WellnessHomeData;
  day: number | null;
  motorReady: boolean;
  statusLabel?: string;
  /** Rótulo de la tarjeta; en la vista del plan sustituye al nombre (ya es el titular). */
  cardLabel?: string;
}) {
  const { navigate, openTests } = useApp();
  const { t } = useI18n();
  const activityCount = data.protocol.length;
  const completion = activityCount ? data.protocolDone / activityCount : 0;
  const completed = new Set(data.protocol.filter(step => step.done).map(step => step.id));
  const stages = [
    {
      title: "Evaluación",
      icon: clipboardOutline,
      done: data.batteriesTotal > 0 && data.batteriesCompleted === data.batteriesTotal,
      action: openTests,
    },
    {
      title: "Nutrición",
      icon: restaurantOutline,
      done: completed.has("diet"),
      action: () => navigate("wellness-diet"),
    },
    {
      title: "Actividad",
      icon: barbellOutline,
      done: completed.has("exercise"),
      action: () => navigate("wellness-exercise"),
    },
    {
      title: "Bienestar",
      icon: moonOutline,
      done: completed.has("emotional"),
      action: () => navigate("wellness-checkin"),
    },
    {
      title: "Seguimiento",
      icon: barChartOutline,
      done: completed.has("vitals"),
      action: () => navigate("wellness-vitals"),
    },
  ];

  return (
    <>
      <section className="wh-plan-card" aria-labelledby="wh-plan-title">
        <div className="wh-plan-top">
          <h2 id="wh-plan-title">
            <IonIcon icon={flagOutline} />
            {cardLabel ?? t("Tu Plan de Bienestar")}
          </h2>
          <span>
            {day === null
              ? (statusLabel ?? t("Día del plan no disponible"))
              : t("Semana {week} de {total}", {
                  week: String(Math.ceil(day / 7)),
                  total: String(Math.ceil(data.totalDays / 7)),
                })}
          </span>
        </div>
        <div className="wh-plan-objective">
          <div>
            <h3>
              <small>{t("Objetivo")}</small>
              {t(GOAL_LABEL[data.plan.goal])}
            </h3>
            <p>
              {motorReady
                ? t("Plan del Motor 365")
                : t("Plan personalizado con IA")}
            </p>
          </div>
          <div className="wh-mini-ring">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" />
              {completion > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  pathLength="100"
                  strokeDasharray={`${completion * 100} 100`}
                />
              )}
            </svg>
            <IonIcon icon={trophyOutline} aria-hidden="true" />
            <strong>
              {data.protocolDone} / {activityCount}
            </strong>
            <span>{t("Actividades completadas")}</span>
          </div>
        </div>
        <div className="wh-plan-stages">
          {stages.map((stage) => (
            <IonButton
              fill="clear"
              className={stage.done ? "is-done" : ""}
              aria-description={t(stage.done ? "Completado" : "Pendiente")}
              key={stage.title}
              onClick={stage.action}
            >
              <span>
                <i>
                  <IonIcon icon={stage.icon} aria-hidden="true" />
                  {stage.done && <IonIcon className="wh-stage-check" icon={checkmark} aria-hidden="true" />}
                </i>
                <span>{t(stage.title)}</span>
              </span>
            </IonButton>
          ))}
        </div>
        <IonButton className="wh-continue" onClick={() => navigate("protocol")}>
          {t("Continuar mi plan")}
          <IonIcon slot="end" icon={arrowForward} />
        </IonButton>
      </section>
      <WellnessProgress
        day={day}
        totalDays={data.totalDays}
        statusLabel={statusLabel}
      />
      <WellnessModules />
    </>
  );
}

export function WellnessProgress({
  day,
  totalDays,
  statusLabel,
}: {
  day: number | null;
  totalDays: number;
  statusLabel?: string;
}) {
  const { navigate } = useApp();
  const { t } = useI18n();
  const progress = day === null ? null : Math.round((day / totalDays) * 100);
  return (
    <IonButton
      fill="clear"
      className="wh-plan-progress"
      onClick={() => navigate("wellness-year")}
    >
      <span className="wh-bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="wh-plan-progress-copy">
        <strong>{t("Tu Progreso")}</strong>
        <span>
          {day === null
            ? (statusLabel ?? t("Día del plan no disponible"))
            : `${t("{day} de {total} días", { day: String(day), total: String(totalDays) })} · ${t("{percent}% del año", { percent: String(progress) })}`}
        </span>
        {day !== null && (
          <IonProgressBar value={day / totalDays} aria-hidden="true" />
        )}
      </span>
      <IonIcon icon={chevronForward} />
    </IonButton>
  );
}

export function WellnessModules() {
  const { navigate, openPanic } = useApp();
  const { t } = useI18n();
  const modules = [
    {
      id: "nutrition",
      title: "Nutrición",
      copy: "Planes y menús con IA.",
      icon: leafOutline,
      image: nutritionPhoto,
      action: () => navigate("wellness-diet"),
    },
    {
      id: "medications",
      title: "Medicamentos",
      copy: "Recordatorios, control y adherencia.",
      icon: medkitOutline,
      image: medicationsPhoto,
      action: () => navigate("medications"),
    },
    {
      id: "community",
      title: "Comunidad",
      copy: "Publicaciones, amigos y apoyo.",
      icon: peopleOutline,
      image: communityPhoto,
      action: () => navigate("com"),
    },
    {
      id: "sos",
      title: "SOS",
      copy: "Ayuda y orientación inmediata.",
      icon: notificationsOutline,
      image: sosPhoto,
      action: openPanic,
    },
  ] as const;

  return (
    <section className="wh-quick" aria-label={t("Accesos rápidos")}>
      <div className="wh-quick-grid">
        {modules.map((module) => (
          <IonButton
            fill="clear"
            className={`wh-shortcut wh-shortcut-${module.id}`}
            key={module.id}
            aria-label={t(module.title)}
            aria-description={t(module.copy)}
            data-sos-access={module.id === "sos" ? true : undefined}
            onClick={module.action}
          >
            <span className="wh-shortcut-content">
              <img
                className="wh-shortcut-photo"
                src={module.image}
                alt=""
                width={640}
                height={360}
                draggable={false}
              />
              <span className="wh-shortcut-copy">
                <span className="wh-shortcut-badge">
                  <IonIcon icon={module.icon} aria-hidden="true" />
                </span>
                <strong>{t(module.title)}</strong>
                <span className="wh-shortcut-description">
                  <span>{t(module.copy)}</span>
                  <span className="wh-shortcut-arrow">
                    <IonIcon icon={chevronForward} aria-hidden="true" />
                  </span>
                </span>
              </span>
            </span>
          </IonButton>
        ))}
      </div>
    </section>
  );
}
