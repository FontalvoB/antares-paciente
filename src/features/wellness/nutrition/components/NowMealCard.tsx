import { CompanionOrb } from "../../../../components/brand/CompanionOrb";
import { IonButton, IonIcon } from "@ionic/react";
import { cameraOutline, refreshOutline } from "ionicons/icons";
import type { DietMeal } from "../diet-plan";
import { MEAL_ART } from "../meal-art";
import type { NutritionFormat } from "../nutrition-format";

interface NowMealCardProps {
  meal: DietMeal;
  /** Hora del plan para esta comida (HH:mm). */
  time: string;
  dishName: string;
  online: boolean;
  /** Hay un borrador de foto sin confirmar para esta comida. */
  hasDraft: boolean;
  canSwap: boolean;
  onEat: () => void;
  onPhoto: () => void;
  onSwap: () => void;
  fmt: NutritionFormat;
}

/**
 * Tarjeta «Ahora» (N2): la comida que toca según el horario del plan, con su
 * ilustración, el plato y lo que aporta. «Lo comí» registra los macros del plan
 * en un toque; foto con IA y cambio de plato quedan como secundarias.
 */
export function NowMealCard({
  meal,
  time,
  dishName,
  online,
  hasDraft,
  canSwap,
  onEat,
  onPhoto,
  onSwap,
  fmt,
}: NowMealCardProps) {
  const { t, format, energy } = fmt;
  const label = t(meal.label);
  return (
    <section
      className="wl-diet-now"
      aria-label={t("Ahora: {meal}", { meal: label })}
    >
      <div className="wl-diet-now-body">
        <div className="wl-diet-now-copy">
          <p className="wl-diet-now-eyebrow">
            <CompanionOrb inline />
            {t("Ahora")} · <span className="wl-num">{time}</span>
          </p>
          <h2 id="wl-diet-now-title">{label}</h2>
          <p className="wl-diet-now-dish">{dishName}</p>
          <p className="wl-diet-now-facts wl-num">
            {energy(meal.kcal)} ·{" "}
            {t("{value} g proteína", {
              value: format(Math.round(meal.proteinG)),
            })}
          </p>
        </div>
        <img
          className="wl-diet-now-art"
          src={MEAL_ART[meal.id]}
          alt=""
          width={112}
          height={112}
          decoding="async"
        />
      </div>
      <IonButton expand="block" className="wl-diet-now-primary" onClick={onEat}>
        {t("Lo comí")}
        <span className="wl-sr-only"> · {label}</span>
      </IonButton>
      <div className="wl-diet-now-secondary">
        <IonButton
          fill="clear"
          className="wl-diet-now-link"
          disabled={!online}
          onClick={onPhoto}
        >
          <IonIcon icon={cameraOutline} slot="start" aria-hidden="true" />
          {hasDraft ? t("Revisar foto") : t("Foto con IA")}
        </IonButton>
        {canSwap && (
          <IonButton fill="clear" className="wl-diet-now-link" onClick={onSwap}>
            <IonIcon icon={refreshOutline} slot="start" aria-hidden="true" />
            {t("Cambiar plato")}
          </IonButton>
        )}
      </div>
      {!online && (
        <p className="wl-diet-meta wl-diet-now-offline">
          {t(
            "Sin conexión: la foto con IA vuelve al reconectar. «Lo comí» se guarda igual.",
          )}
        </p>
      )}
    </section>
  );
}
