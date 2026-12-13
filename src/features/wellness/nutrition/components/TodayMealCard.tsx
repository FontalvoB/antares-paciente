import { useId, useState } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { motion, useReducedMotion } from "framer-motion";
import { cameraOutline, checkmarkCircle, chevronDown } from "ionicons/icons";
import foodArt from "../../../../assets/home-v2/food.webp";
import type { DietMacros, DietMeal } from "../diet-plan";
import type { MealLog } from "../diet-store";
import { FOODS } from "../meal-catalog";
import type { FoodId } from "../meal-catalog";
import { hapticPress, REDUCED, SPRING } from "../nutrition-feedback";
import type { NutritionFormat } from "../nutrition-format";

interface TodayMealCardProps {
  meal: DietMeal;
  entry?: MealLog;
  hasDraft: boolean;
  /** Recién registrada en esta sesión: dispara M15 (check + destello de fila). */
  celebrate: boolean;
  /** Siguiente comida pendiente: muestra el chip "Registrar" (Figma P2 · 01). */
  next?: boolean;
  /** Nota del motor/cierre del día para la cena (cenar más ligero o antes). */
  note?: string;
  online: boolean;
  onEat: () => void;
  onPhoto: () => void;
  fmt: NutritionFormat;
}

/** Hora local HH:mm del registro (los registros antiguos no la guardan). */
function loggedTime(iso: string | undefined, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * Comida del día en fila compacta (P2 · 01): miniatura de 48 px, nombre,
 * resumen y kcal; la siguiente pendiente lleva "Registrar" y las registradas
 * un check. El detalle (alimentos, porciones, "Lo comí" y foto) se despliega
 * al tocar la fila para que las cuatro comidas quepan en el primer pliegue.
 */
export function TodayMealCard({
  meal,
  entry,
  hasDraft,
  celebrate,
  next = false,
  note,
  online,
  onEat,
  onPhoto,
  fmt,
}: TodayMealCardProps) {
  const { t, lang, locale, energy, grams, macros } = fmt;
  const reduced = useReducedMotion();
  const uid = useId();
  const [open, setOpen] = useState(next);
  const name = t(meal.label);
  const values: DietMacros = entry?.values ?? meal;
  const confirmedPhoto = entry && "grams" in entry.values ? entry.values : null;
  const foodName = (id: string, label?: { es: string; en: string }) =>
    label ? (lang === "en" ? label.en : label.es) : t(FOODS[id as FoodId][0]);
  const summary = meal.ingredients
    .slice(0, 2)
    .map(({ id, name: label }) => foodName(id, label))
    .join(", ");
  const time = loggedTime(entry?.loggedAt, locale);
  const detailsId = `${uid}-details`;
  const titleId = `wl-meal-${meal.id}`;

  return (
    <section
      id={`wl-meal-card-${meal.id}`}
      className={`wl-diet-meal is-compact${entry ? " is-logged" : ""}${next && !entry ? " is-next" : ""}${celebrate ? " is-flash" : ""}${open ? " is-open" : ""}`}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className="wl-diet-meal-row">
        {entry ? (
          <span className="wl-diet-meal-art is-logged" aria-hidden="true">
            <img
              src={foodArt}
              alt=""
              width={48}
              height={48}
              decoding="async"
              draggable={false}
            />
          </span>
        ) : (
          <button
            type="button"
            className="wl-diet-meal-art is-pending wl-press"
            disabled={!online && !hasDraft}
            aria-label={t("Tomar foto de {meal}", { meal: name })}
            onClick={() => {
              hapticPress();
              onPhoto();
            }}
          >
            <IonIcon icon={cameraOutline} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="wl-diet-meal-toggle"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="wl-diet-meal-title">
            <span id={titleId}>{name}</span>
            {time && <span className="wl-num"> · {time}</span>}
          </span>
          <span className="wl-diet-meal-sub">
            {summary && <>{summary} · </>}
            <span className="wl-num">{energy(values.kcal)}</span>
          </span>
        </button>
        {entry ? (
          <motion.span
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
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span className="wl-sr-only">{t("Registrada")}</span>
          </motion.span>
        ) : next ? (
          <IonButton size="small" className="wl-diet-meal-cta" onClick={onEat}>
            {t("Registrar")}
          </IonButton>
        ) : (
          <IonIcon
            icon={chevronDown}
            className="wl-diet-meal-chevron"
            aria-hidden="true"
          />
        )}
      </div>
      <div id={detailsId} className="wl-diet-meal-details" hidden={!open}>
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
                <span>{foodName(id, label)}</span>
                <span className="wl-num">{grams(portion)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="wl-diet-meal-values">
          <strong>{energy(values.kcal)}</strong> · {macros(values)}
        </p>
        <div className="wl-diet-actions">
          {/* Rediseño: «Registrar» de la fila es el primario; «Lo comí» es tonal. */}
          {!entry && (
            <IonButton className="wl-tonal" onClick={onEat}>
              {t("Lo comí")}
            </IonButton>
          )}
          <IonButton
            fill="clear"
            disabled={!online && !hasDraft}
            onClick={onPhoto}
          >
            <IonIcon icon={cameraOutline} slot="start" aria-hidden="true" />
            {hasDraft ? t("Revisar registro") : t("Foto de comida")}
          </IonButton>
        </div>
      </div>
    </section>
  );
}
