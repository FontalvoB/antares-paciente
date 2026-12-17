import { useId } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { motion, useReducedMotion } from "framer-motion";
import { cameraOutline, checkmarkCircle, chevronDown } from "ionicons/icons";
import { refreshOutline } from "ionicons/icons";
import type { DietMacros, DietMeal } from "../diet-plan";
import { measuredTotals } from "../diet-store";
import type { MealLog } from "../diet-store";
import { REDUCED, SPRING } from "../nutrition-feedback";
import type { NutritionFormat } from "../nutrition-format";
import { MEAL_ART } from "../meal-art";
import { FoodItems, foodLabel } from "./FoodItems";

interface TodayMealCardProps {
  meal: DietMeal;
  entry?: MealLog;
  hasDraft: boolean;
  /** Recién registrada en esta sesión: dispara M15 (check + destello de fila). */
  celebrate: boolean;
  /** Es la comida de la tarjeta «Ahora»: la fila la marca sin repetir la CTA. */
  now?: boolean;
  /** Hora del plan (HH:mm) para las comidas aún sin registrar. */
  plannedTime: string;
  /** Su hora ya pasó y sigue sin registrar. */
  overdue?: boolean;
  /** Nota del motor/cierre del día para la cena (cenar más ligero o antes). */
  note?: string;
  online: boolean;
  /** Desplegada (N11: una a la vez; el estado vive en la lista). */
  open: boolean;
  onToggle: () => void;
  onEat: () => void;
  onPhoto: () => void;
  fmt: NutritionFormat;
  /** AWA-248: hay alternativas equivalentes (SwapSheet) para esta comida. */
  canSwap?: boolean;
  /** Abre la hoja «Cambiar plato»; solo se ofrece si la comida no está registrada. */
  onSwap?: () => void;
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
 * Comida de la línea del día (N3): ilustración de la comida, nombre y hora
 * (la del plan o la del registro), plato y kcal, y su estado (registrada,
 * «Ahora» o «Pendiente»). N11: toda la fila es tocable; el despliegue muestra
 * los alimentos con su ícono 3D y porción, chips de macros, «Lo comí» como
 * acción y «Foto de comida» como secundaria.
 */
export function TodayMealCard({
  meal,
  entry,
  hasDraft,
  celebrate,
  now = false,
  plannedTime,
  overdue = false,
  note,
  online,
  open,
  onToggle,
  onEat,
  onPhoto,
  fmt,
  canSwap = false,
  onSwap,
}: TodayMealCardProps) {
  const { t, locale, energy, grams, format } = fmt;
  const reduced = useReducedMotion();
  const uid = useId();
  const name = t(meal.label);
  const values: Partial<DietMacros> = entry ? measuredTotals([entry]) : meal;
  const confirmedPhoto = entry && "grams" in entry.values ? entry.values : null;
  const summary = entry
    ? (entry.confirmedItems ?? entry.values.items)?.map((food) => food.name).join(", ")
    : meal.ingredients
        .slice(0, 2)
        .map((item) => foodLabel(item, fmt))
        .join(", ");
  const time = entry ? loggedTime(entry.loggedAt, locale) : plannedTime;
  const detailsId = `${uid}-details`;
  const titleId = `wl-meal-${meal.id}`;

  return (
    <section
      id={`wl-meal-card-${meal.id}`}
      className={`wl-diet-meal is-compact${entry ? " is-logged" : ""}${now && !entry ? " is-now" : ""}${celebrate ? " is-flash" : ""}${open ? " is-open" : ""}`}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <button
        type="button"
        className="wl-diet-meal-row wl-diet-meal-toggle"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={onToggle}
      >
        <span
          className={`wl-diet-meal-art${entry ? " is-logged" : ""}`}
          aria-hidden="true"
        >
          <img
            src={MEAL_ART[meal.id]}
            alt=""
            width={56}
            height={56}
            decoding="async"
            draggable={false}
          />
        </span>
        <span className="wl-diet-meal-text">
          {/* P0 200 %: el estado va en la línea del título y, si no cabe, baja
              debajo; ya no le quita ancho al nombre. */}
          <span className="wl-diet-meal-head">
            <span className="wl-diet-meal-title">
              <span id={titleId}>{name}</span>
              {time && <span className="wl-num"> · {time}</span>}
            </span>
            {!entry && (now || overdue) && (
              <span className={`wl-diet-meal-state${now ? " is-now" : ""}`}>
                {now ? t("Ahora") : t("Pendiente")}
              </span>
            )}
          </span>
          <span className="wl-diet-meal-sub">
            {summary && <span className="wl-diet-meal-dish">{summary}</span>}
            <span className="wl-num wl-diet-meal-kcal">
              {summary && " · "}
              {values.kcal == null ? t("Registrada") : energy(values.kcal)}
            </span>
          </span>
        </span>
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
        ) : null}
        <IonIcon
          icon={chevronDown}
          className="wl-diet-meal-chevron"
          aria-hidden="true"
        />
      </button>
      {/* AWA-241: el cambio de plato se ve en cada plato, sin desplegarlo
          (mismo botón que la tarjeta «Ahora», sin atributos Vita). */}
      {!entry && canSwap && onSwap && (
        <div className="wl-diet-meal-swap">
          <IonButton fill="clear" size="small" aria-describedby={titleId} onClick={onSwap}>
            <IonIcon icon={refreshOutline} slot="start" aria-hidden="true" />
            {t("Cambiar plato")}
          </IonButton>
          <span className="wl-diet-meal-swap-hint">{t("Misma meta de kcal")}</span>
        </div>
      )}
      {/* N11: altura + opacidad animadas (CSS, 240 ms); cerrado queda inerte. */}
      <div id={detailsId} className="wl-diet-meal-details" inert={!open}>
        <div className="wl-diet-meal-details-inner">
          {note && <p className="wl-diet-meal-note">{note}</p>}
          {entry ? (
            <>
              {entry.confirmedItems?.map((food, i) => (
                <p key={i}>{food.name} · {food.portion}</p>
              ))}
              {entry.values.items?.map((food, i) => (
                <p key={i}>
                  {food.name} ·{" "}
                  {food.unit === "unit"
                    ? t("{count} u.", { count: format(food.amount) })
                    : grams(food.amount)}
                </p>
              ))}

              <p>
                <span>{t("Registro confirmado")}</span>
                {confirmedPhoto && confirmedPhoto.grams !== null && (
                  <> · {grams(confirmedPhoto.grams)}</>
                )}
              </p>
            </>
          ) : (
            <FoodItems
              items={meal.ingredients}
              fallbackArt={MEAL_ART[meal.id]}
              fmt={fmt}
            />
          )}
          <ul className="wl-diet-macro-chips" aria-label={t("Aporte")}>
            {values.kcal != null && (
              <li className="is-kcal">{energy(values.kcal)}</li>
            )}
            {values.proteinG != null && (
              <li>
                {t("{value} g proteína", {
                  value: format(Math.round(values.proteinG)),
                })}
              </li>
            )}
            {values.carbsG != null && (
              <li>
                {t("{value} g carbohidratos", {
                  value: format(Math.round(values.carbsG)),
                })}
              </li>
            )}
            {values.fatG != null && (
              <li>
                {t("{value} g grasas", {
                  value: format(Math.round(values.fatG)),
                })}
              </li>
            )}
          </ul>
          <div className="wl-diet-actions">
            {!entry && (
              <IonButton className="wl-diet-meal-eat" onClick={onEat}>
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
      </div>
    </section>
  );
}
