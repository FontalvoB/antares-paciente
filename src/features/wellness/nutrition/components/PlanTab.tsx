import { useState } from "react";
import type { ReactNode } from "react";
import { IonButton, IonIcon, IonModal } from "@ionic/react";
import { checkmarkCircle, refreshOutline } from "ionicons/icons";
import { localISODate } from "../../state/wellness-home-store";
import { swapAlternatives } from "../diet-plan";
import type { DietDish, DietMacros, DietMeal } from "../diet-plan";
import { FOODS, MEAL_IDS } from "../meal-catalog";
import type { FoodId, MealId } from "../meal-catalog";
import type { NutritionFormat } from "../nutrition-format";

export interface DayPlan {
  plan: {
    meals: readonly DietMeal[];
    options: readonly DietDish[][];
    total: DietMacros;
    baseline: DietMacros;
    targetKcal?: number;
  } | null;
  eaten: Partial<Record<MealId, unknown>>;
  /** Motivo por el que no hay menú para ese día (p. ej. el motor solo da hoy). */
  unavailable?: string;
}

interface PlanTabProps {
  today: Date;
  startDate: string;
  planFor: (date: Date) => DayPlan;
  /** Persiste la elección; `false` si el plan no la conservó o falló el guardado. */
  onSwap: (date: Date, id: MealId, option: number) => boolean;
  fmt: NutritionFormat;
  children?: ReactNode;
}

const STRIP_RADIUS = 3;

function shift(date: Date, days: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Plan (AWA-195): selector de 7 días centrado en hoy y sustitución de platos. */
export function PlanTab({
  today,
  startDate,
  planFor,
  onSwap,
  fmt,
  children,
}: PlanTabProps) {
  const { t, lang, locale, format, energy, macros } = fmt;
  const [selected, setSelected] = useState(() => localISODate(today));
  const [swapMeal, setSwapMeal] = useState<MealId | null>(null);
  const [swapFailed, setSwapFailed] = useState(false);
  const todayIso = localISODate(today);
  const days = Array.from({ length: STRIP_RADIUS * 2 + 1 }, (_, index) =>
    shift(today, index - STRIP_RADIUS),
  );
  const selectedDate =
    days.find((day) => localISODate(day) === selected) ?? today;
  const day = planFor(selectedDate);
  const editable = selected >= todayIso;
  const dishName = (dish: DietDish) =>
    dish.ingredients
      .map(({ id, name }) =>
        name ? (lang === "en" ? name.en : name.es) : t(FOODS[id as FoodId][0]),
      )
      .join(" · ");
  const swapping =
    swapMeal && day.plan
      ? day.plan.meals.find((meal) => meal.id === swapMeal)
      : undefined;
  const alternatives =
    swapMeal && day.plan ? swapAlternatives(day.plan, swapMeal) : [];

  return (
    <div className="wl-diet-plan">
      <div
        className="wl-diet-days"
        role="group"
        aria-label={t("Días del plan")}
      >
        {days.map((date) => {
          const iso = localISODate(date);
          const logged = Object.values(planFor(date).eaten).filter(
            Boolean,
          ).length;
          const beforeStart = iso < startDate;
          return (
            <button
              key={iso}
              type="button"
              className={`wl-diet-day${iso === selected ? " is-selected" : ""}${iso === todayIso ? " is-today" : ""}`}
              aria-pressed={iso === selected}
              disabled={beforeStart}
              aria-label={`${date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}${logged ? ` · ${t("{count} de 4 comidas registradas", { count: format(logged) })}` : ""}`}
              onClick={() => setSelected(iso)}
            >
              <span className="wl-diet-day-name" aria-hidden="true">
                {date
                  .toLocaleDateString(locale, { weekday: "short" })
                  .replace(".", "")}
              </span>
              <span className="wl-diet-day-number wl-num" aria-hidden="true">
                {date.getDate()}
              </span>
              <span
                className={`wl-diet-day-dot${logged ? " is-on" : ""}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {day.plan ? (
        <ol className="wl-diet-plan-meals">
          {MEAL_IDS.map((id) => {
            const meal = day.plan!.meals.find((item) => item.id === id);
            if (!meal) return null;
            const eaten = Boolean(day.eaten[id]);
            const canChange =
              editable && !eaten && swapAlternatives(day.plan!, id).length > 0;
            return (
              <li key={id} className="wl-glass wl-diet-plan-meal">
                <div>
                  <p className="wl-diet-plan-label">{t(meal.label)}</p>
                  <h3>{dishName(meal)}</h3>
                  <p className="wl-num">
                    {energy(meal.kcal)} · {macros(meal)}
                  </p>
                  {eaten && (
                    <span className="wp-done">
                      <IonIcon icon={checkmarkCircle} aria-hidden="true" />{" "}
                      {t("Registrada")}
                    </span>
                  )}
                </div>
                {canChange && (
                  <IonButton
                    fill="outline"
                    onClick={() => {
                      setSwapFailed(false);
                      setSwapMeal(id);
                    }}
                  >
                    <IonIcon
                      icon={refreshOutline}
                      slot="start"
                      aria-hidden="true"
                    />
                    {t("Cambiar")}
                    <span className="wl-sr-only"> {t(meal.label)}</span>
                  </IonButton>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p role="status" className="wl-glass wl-diet-empty">
          {day.unavailable ?? t("Día del plan no disponible")}
        </p>
      )}

      {children}

      <IonModal
        className="wl-diet-sheet"
        isOpen={Boolean(swapMeal)}
        breakpoints={[0, 0.65, 1]}
        initialBreakpoint={0.65}
        aria-labelledby="wl-diet-swap-title"
        onDidDismiss={() => setSwapMeal(null)}
      >
        {swapping && (
          <div className="wl-diet-dialog">
            <h2 id="wl-diet-swap-title">
              {t("Cambiar {meal}", { meal: t(swapping.label).toLowerCase() })}
            </h2>
            <p>
              {t(
                "Alternativas con energía similar (±10 %) y macros parecidos.",
              )}
            </p>
            <p className="wl-diet-current">
              <strong>{t("Ahora")}:</strong> {dishName(swapping)} ·{" "}
              {energy(swapping.kcal)}
            </p>
            {alternatives.length ? (
              <ul className="wl-diet-alternatives">
                {alternatives.map((dish) => {
                  const diff = Math.round(dish.kcal - swapping.kcal);
                  return (
                    <li key={dish.option}>
                      <button
                        type="button"
                        className="wl-diet-alternative wl-press"
                        onClick={() => {
                          if (onSwap(selectedDate, swapping.id, dish.option))
                            setSwapMeal(null);
                          else setSwapFailed(true);
                        }}
                      >
                        <strong>{dishName(dish)}</strong>
                        <span className="wl-num">
                          {energy(dish.kcal)} ({diff >= 0 ? "+" : "−"}
                          {format(Math.abs(diff))}) · {macros(dish)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p role="status">
                {t(
                  "No hay alternativas equivalentes en tu catálogo para esta comida.",
                )}
              </p>
            )}
            {swapFailed && (
              <p role="alert">
                {t(
                  "No pudimos conservar el cambio de plato. Inténtalo de nuevo.",
                )}
              </p>
            )}
            <IonButton fill="clear" onClick={() => setSwapMeal(null)}>
              {t("Cerrar")}
            </IonButton>
          </div>
        )}
      </IonModal>
    </div>
  );
}
