import { useState } from "react";
import {
  IonButton,
  IonContent,
  IonFooter,
  IonIcon,
  IonModal,
} from "@ionic/react";
import { checkmarkCircle, ellipseOutline } from "ionicons/icons";
import { swapAlternatives } from "../diet-plan";
import type { DietDish, DietMacros, DietMeal } from "../diet-plan";
import { foodArt } from "../food-art";
import { MEAL_ART } from "../meal-art";
import type { MealId } from "../meal-catalog";
import type { NutritionFormat } from "../nutrition-format";
import { FoodItems } from "./FoodItems";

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

/** Diferencia clave frente al plato actual: energía y, si destaca, proteína. */
function keyDifference(
  dish: DietDish,
  current: DietDish,
  fmt: NutritionFormat,
) {
  const { t, format } = fmt;
  const kcal = Math.round(dish.kcal - current.kcal);
  const protein = Math.round(dish.proteinG - current.proteinG);
  const energyDiff =
    kcal === 0
      ? t("Misma energía")
      : t("{sign}{value} kcal", {
          sign: kcal > 0 ? "+" : "−",
          value: format(Math.abs(kcal)),
        });
  const proteinNote =
    protein >= 5
      ? t("más proteína")
      : protein <= -5
        ? t("menos proteína")
        : undefined;
  return { energyDiff, proteinNote };
}

/**
 * Hoja «Cambiar plato» (N11): el plato actual y sus alternativas como
 * tarjetas ricas (íconos de alimentos, diferencia clave destacada, selección
 * visible) y un único CTA fijo abajo que aplica el cambio elegido.
 */
export function SwapSheet({
  plan,
  mealId,
  onClose,
  onSwap,
  dishName,
  fmt,
}: SwapSheetProps) {
  const { t, energy } = fmt;
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const swapping =
    mealId && plan ? plan.meals.find((meal) => meal.id === mealId) : undefined;
  const alternatives = mealId && plan ? swapAlternatives(plan, mealId) : [];
  const apply = () => {
    if (!swapping || selected === null) return;
    if (onSwap(swapping.id, selected)) onClose();
    else setFailed(true);
  };
  return (
    <IonModal
      className="wl-diet-sheet"
      isOpen={Boolean(mealId)}
      breakpoints={[0, 0.75, 1]}
      initialBreakpoint={0.75}
      // El contenido se desplaza dentro del punto de parada y el CTA queda fijo.
      expandToScroll={false}
      aria-labelledby="wl-diet-swap-title"
      onWillPresent={() => {
        setFailed(false);
        setSelected(null);
      }}
      onDidDismiss={onClose}
    >
      {swapping && (
        <>
          <IonContent className="wl-diet-swap-content">
            <div className="wl-diet-dialog wl-diet-swap">
              <h2 id="wl-diet-swap-title">
                {t("Cambiar {meal}", { meal: t(swapping.label).toLowerCase() })}
              </h2>
              <p>
                {t(
                  "Alternativas con energía similar (±10 %) y macros parecidos.",
                )}
              </p>
              <section
                className="wl-diet-swap-current"
                aria-label={t("Plato actual")}
              >
                <span className="wl-diet-swap-tag">{t("Ahora")}</span>
                <DishIcons dish={swapping} fallback={MEAL_ART[swapping.id]} />
                <strong>{dishName(swapping)}</strong>
                <span className="wl-num">{energy(swapping.kcal)}</span>
              </section>
              {alternatives.length ? (
                <ul className="wl-diet-alternatives" role="radiogroup">
                  {alternatives.map((dish) => {
                    const { energyDiff, proteinNote } = keyDifference(
                      dish,
                      swapping,
                      fmt,
                    );
                    const isSelected = selected === dish.option;
                    return (
                      <li key={dish.option}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`wl-diet-alternative wl-press${isSelected ? " is-selected" : ""}`}
                          onClick={() => {
                            setFailed(false);
                            setSelected(dish.option);
                          }}
                        >
                          <span className="wl-diet-alternative-head">
                            <strong>{dishName(dish)}</strong>
                            <IonIcon
                              icon={
                                isSelected ? checkmarkCircle : ellipseOutline
                              }
                              className="wl-diet-alternative-check"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="wl-diet-alternative-diff">
                            <span className="wl-diet-diff-chip">
                              {energyDiff}
                            </span>
                            {proteinNote && (
                              <span className="wl-diet-diff-chip is-protein">
                                {proteinNote}
                              </span>
                            )}
                          </span>
                          <FoodItems
                            items={dish.ingredients}
                            fallbackArt={MEAL_ART[swapping.id]}
                            fmt={fmt}
                            className="is-compact"
                          />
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
            </div>
          </IonContent>
          <IonFooter className="wl-diet-swap-footer">
            {alternatives.length > 0 && (
              <IonButton
                expand="block"
                disabled={selected === null}
                onClick={apply}
              >
                {t("Cambiar a este plato")}
              </IonButton>
            )}
            <IonButton fill="clear" expand="block" onClick={onClose}>
              {alternatives.length ? t("Mantener el actual") : t("Cerrar")}
            </IonButton>
          </IonFooter>
        </>
      )}
    </IonModal>
  );
}

/** Hasta cuatro íconos de los alimentos del plato, en fila. */
function DishIcons({ dish, fallback }: { dish: DietDish; fallback: string }) {
  return (
    <span className="wl-diet-dish-icons" aria-hidden="true">
      {dish.ingredients.slice(0, 4).map((item) => (
        <img key={item.id} src={foodArt(item.id) ?? fallback} alt="" />
      ))}
    </span>
  );
}
