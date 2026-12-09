import { IonButton, IonIcon } from "@ionic/react";
import { motion, useReducedMotion } from "framer-motion";
import { cameraOutline, checkmarkCircle } from "ionicons/icons";
import type { DietMacros, DietMeal } from "../diet-plan";
import type { MealLog } from "../diet-store";
import { FOODS } from "../meal-catalog";
import type { FoodId } from "../meal-catalog";
import { REDUCED, SPRING } from "../nutrition-feedback";
import type { NutritionFormat } from "../nutrition-format";

interface TodayMealCardProps {
  meal: DietMeal;
  entry?: MealLog;
  hasDraft: boolean;
  /** Recién registrada en esta sesión: dispara M15 (check + destello de fila). */
  celebrate: boolean;
  /** Nota del motor/cierre del día para la cena (cenar más ligero o antes). */
  note?: string;
  online: boolean;
  onEat: () => void;
  onPhoto: () => void;
  fmt: NutritionFormat;
}

/** Comida del día: ingredientes, registro directo ("Lo comí") y foto/revisión. */
export function TodayMealCard({
  meal,
  entry,
  hasDraft,
  celebrate,
  note,
  online,
  onEat,
  onPhoto,
  fmt,
}: TodayMealCardProps) {
  const { t, lang, energy, grams, macros } = fmt;
  const reduced = useReducedMotion();
  const name = t(meal.label);
  const values: DietMacros = entry?.values ?? meal;
  const confirmedPhoto = entry && "grams" in entry.values ? entry.values : null;
  return (
    <section
      id={`wl-meal-card-${meal.id}`}
      className={`wl-glass wl-diet-meal${entry ? " is-logged" : ""}${celebrate ? " is-flash" : ""}`}
      aria-labelledby={`wl-meal-${meal.id}`}
      tabIndex={-1}
    >
      <div className="wl-diet-meal-head">
        <h3 id={`wl-meal-${meal.id}`}>{name}</h3>
        {entry && (
          <motion.div
            key={celebrate ? "celebrate" : "static"}
            className="wl-diet-done"
            initial={
              celebrate
                ? reduced
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.6 }
                : false
            }
            animate={{ opacity: 1, scale: 1 }}
            transition={reduced ? REDUCED : SPRING.badge}
          >
            <span className="wp-done">
              <IonIcon icon={checkmarkCircle} aria-hidden="true" />{" "}
              {t("Registrada")}
            </span>
          </motion.div>
        )}
      </div>
      {note && <p>{note}</p>}
      {confirmedPhoto ? (
        <p>
          {t("Registro confirmado")}
          {confirmedPhoto.grams !== null && (
            <> · {grams(confirmedPhoto.grams)}</>
          )}
        </p>
      ) : (
        <ul className="wl-diet-ingredients">
          {meal.ingredients.map(({ id, name: label, grams: portion }) => (
            <li key={id}>
              <span>
                {label
                  ? lang === "en"
                    ? label.en
                    : label.es
                  : t(FOODS[id as FoodId][0])}
              </span>
              <span className="wl-num">{grams(portion)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="wl-diet-meal-values">
        <strong>{energy(values.kcal)}</strong> · {macros(values)}
      </p>
      <div className="wl-diet-actions">
        {!entry && <IonButton onClick={onEat}>{t("Lo comí")}</IonButton>}
        <IonButton
          fill="clear"
          disabled={!online && !hasDraft}
          onClick={onPhoto}
        >
          <IonIcon icon={cameraOutline} slot="start" aria-hidden="true" />
          {hasDraft ? t("Revisar registro") : t("Foto de comida")}
        </IonButton>
      </div>
    </section>
  );
}
