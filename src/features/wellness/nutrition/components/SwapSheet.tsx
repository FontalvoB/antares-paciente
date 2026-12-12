import { useState } from "react";
import { IonButton, IonModal } from "@ionic/react";
import { swapAlternatives } from "../diet-plan";
import type { DietDish, DietMacros, DietMeal } from "../diet-plan";
import type { MealId } from "../meal-catalog";
import type { NutritionFormat } from "../nutrition-format";

export interface SwapPlan {
  meals: readonly DietMeal[];
  options: readonly DietDish[][];
  total: DietMacros;
  baseline: DietMacros;
  targetKcal?: number;
}

interface SwapSheetProps {
  plan: SwapPlan | null;
  /** Comida a cambiar; `null` cierra la hoja. */
  mealId: MealId | null;
  onClose: () => void;
  /** Persiste la elección; `false` si el plan no la conservó o falló el guardado. */
  onSwap: (id: MealId, option: number) => boolean;
  dishName: (dish: DietDish) => string;
  fmt: NutritionFormat;
}

/** Hoja «Cambiar plato»: alternativas del mismo catálogo con energía similar. */
export function SwapSheet({
  plan,
  mealId,
  onClose,
  onSwap,
  dishName,
  fmt,
}: SwapSheetProps) {
  const { t, format, energy, macros } = fmt;
  const [failed, setFailed] = useState(false);
  const swapping =
    mealId && plan ? plan.meals.find((meal) => meal.id === mealId) : undefined;
  const alternatives = mealId && plan ? swapAlternatives(plan, mealId) : [];
  return (
    <IonModal
      className="wl-diet-sheet"
      isOpen={Boolean(mealId)}
      breakpoints={[0, 0.65, 1]}
      initialBreakpoint={0.65}
      aria-labelledby="wl-diet-swap-title"
      onWillPresent={() => setFailed(false)}
      onDidDismiss={onClose}
    >
      {swapping && (
        <div className="wl-diet-dialog">
          <h2 id="wl-diet-swap-title">
            {t("Cambiar {meal}", { meal: t(swapping.label).toLowerCase() })}
          </h2>
          <p>
            {t("Alternativas con energía similar (±10 %) y macros parecidos.")}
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
                        if (onSwap(swapping.id, dish.option)) onClose();
                        else setFailed(true);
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
          {failed && (
            <p role="alert">
              {t(
                "No pudimos conservar el cambio de plato. Inténtalo de nuevo.",
              )}
            </p>
          )}
          <IonButton fill="clear" onClick={onClose}>
            {t("Cerrar")}
          </IonButton>
        </div>
      )}
    </IonModal>
  );
}
