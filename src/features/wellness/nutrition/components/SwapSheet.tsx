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

/** Diferencia firmada frente al plato actual: «+12 kcal», «−3 g» o «Igual». */
function signedDelta(value: number, unit: (n: number) => string, fmt: NutritionFormat) {
  const rounded = Math.round(value);
  if (rounded === 0) return fmt.t("Igual");
  return `${rounded > 0 ? "+" : "−"}${unit(Math.abs(rounded))}`;
}

/**
 * AWA-241: calorías y proteína de un plato con su diferencia frente al actual.
 * Es la prueba visible de que el cambio conserva el consumo calórico.
 */
function DishCompare({ dish, current, fmt }: { dish: DietDish; current: DietDish; fmt: NutritionFormat }) {
  const { t, energy, grams } = fmt;
  const rows = [
    // La diferencia sale de los valores redondeados que se ven: 706 frente a 707 es −1, no «Igual».
    {
      key: "kcal", label: t("Calorías"), value: energy(dish.kcal),
      delta: Math.round(dish.kcal) - Math.round(current.kcal), unit: energy,
    },
    {
      key: "protein", label: t("Proteína"), value: grams(Math.round(dish.proteinG)),
      delta: Math.round(dish.proteinG) - Math.round(current.proteinG), unit: grams,
    },
  ];
  return (
    <span className="wl-diet-swap-compare">
      {rows.map((row) => {
        const same = Math.round(row.delta) === 0;
        return (
          <span key={row.key} className={`wl-diet-swap-metric is-${row.key}`}>
            <span className="wl-diet-swap-label">{row.label}</span>
            <span className="wl-diet-swap-figures">
              <span className="wl-num wl-diet-swap-value">{row.value}</span>
              <span className={`wl-num wl-diet-swap-delta${same ? " is-same" : ""}`}>
                {signedDelta(row.delta, row.unit, fmt)}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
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
  const { t, energy, format } = fmt;
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const swapping =
    mealId && plan ? plan.meals.find((meal) => meal.id === mealId) : undefined;
  const alternatives = mealId && plan ? swapAlternatives(plan, mealId) : [];
  const chosen = alternatives.find((dish) => dish.option === selected);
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
                  "Opciones con calorías y proteína parecidas a tu plato (±10 %). Tu meta del día no cambia.",
                )}
              </p>
              <section
                className="wl-diet-swap-current"
                aria-label={t("Plato actual")}
              >
                <span className="wl-diet-swap-tag">{t("Ahora")}</span>
                <DishIcons dish={swapping} fallback={MEAL_ART[swapping.id]} />
                <strong>{dishName(swapping)}</strong>
                <span className="wl-num">
                  {energy(swapping.kcal)} · {t("{value} g proteína", { value: format(Math.round(swapping.proteinG)) })}
                </span>
              </section>
              {alternatives.length ? (
                <ul className="wl-diet-alternatives" role="radiogroup">
                  {alternatives.map((dish) => {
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
                          <DishCompare dish={dish} current={swapping} fmt={fmt} />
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
            {chosen && plan && (
              <p className="wl-diet-swap-total" role="status">
                <span>{t("Total del día")}</span>
                <span className="wl-num">
                  {energy(plan.total.kcal)}
                  <span aria-hidden="true"> → </span>
                  <span className="wl-sr-only"> {t("pasa a")} </span>
                  <strong>
                    {energy(Math.round(plan.total.kcal) - Math.round(swapping.kcal) + Math.round(chosen.kcal))}
                  </strong>
                </span>
              </p>
            )}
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
