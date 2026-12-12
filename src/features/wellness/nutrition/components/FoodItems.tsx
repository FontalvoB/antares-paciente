import { foodArt } from "../food-art";
import { foodKcal, foodPortion } from "../food-portion";
import { FOODS } from "../meal-catalog";
import type { FoodId } from "../meal-catalog";
import type { NutritionFormat } from "../nutrition-format";

export interface FoodItem {
  id: string;
  grams: number;
  name?: { es: string; en: string };
}

interface FoodItemsProps {
  items: readonly FoodItem[];
  /** Ilustración de la comida: respaldo si un código no tiene ícono. */
  fallbackArt: string;
  fmt: NutritionFormat;
  className?: string;
}

/** Nombre localizado del alimento: el del motor si viene, si no el catálogo. */
export function foodLabel(
  item: Pick<FoodItem, "id" | "name">,
  fmt: Pick<NutritionFormat, "t" | "lang">,
) {
  if (item.name) return fmt.lang === "en" ? item.name.en : item.name.es;
  const food = FOODS[item.id as FoodId];
  return food ? fmt.t(food[0]) : item.id;
}

/**
 * Alimentos de un plato (N11): ícono 3D por código, nombre, porción humana
 * («2 huevos», «150 g») y kcal si el catálogo local la conoce.
 */
export function FoodItems({
  items,
  fallbackArt,
  fmt,
  className,
}: FoodItemsProps) {
  const { t, format } = fmt;
  // kcal por alimento solo si el catálogo local las conoce todas: nunca a medias.
  const showKcal = items.every(
    (item) => foodKcal(item.id, item.grams) !== undefined,
  );
  return (
    <ul className={`wl-diet-foods${className ? ` ${className}` : ""}`}>
      {items.map((item) => {
        const portion = foodPortion(item.id, item.grams);
        const kcal = showKcal ? foodKcal(item.id, item.grams) : undefined;
        return (
          <li key={item.id} className="wl-diet-food">
            <img
              className="wl-diet-food-icon"
              src={foodArt(item.id) ?? fallbackArt}
              alt=""
              aria-hidden="true"
              decoding="async"
              draggable={false}
            />
            <span className="wl-diet-food-name">{foodLabel(item, fmt)}</span>
            <span className="wl-diet-food-portion wl-num">
              {portion.kind === "units"
                ? t("{count} {unit}", {
                    count: format(portion.count),
                    unit: t(portion.noun),
                  })
                : t("{value} g", { value: format(portion.grams) })}
              {kcal !== undefined && (
                <small>{t("{value} kcal", { value: format(kcal) })}</small>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
