import { useMemo } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import type { DietMacros } from "./diet-plan";

/** Formateadores localizados compartidos por las pestañas de Nutrición. */
export function useNutritionFormat() {
  const { t, lang } = useI18n();
  return useMemo(() => {
    const locale = lang === "en" ? "en-US" : "es-CO";
    const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const format = (value: number) => numbers.format(value);
    const energy = (value: number) =>
      t("{value} kcal", { value: format(Math.round(value)) });
    const grams = (value: number) => t("{value} g", { value: format(value) });
    const ml = (value: number) => t("{value} ml", { value: format(value) });
    const macros = ({ proteinG, carbsG, fatG }: Omit<DietMacros, "kcal">) =>
      t("{protein} proteína · {carbs} carbohidratos · {fat} grasas", {
        protein: grams(proteinG),
        carbs: grams(carbsG),
        fat: grams(fatG),
      });
    return { t, lang, locale, format, energy, grams, ml, macros };
  }, [t, lang]);
}

export type NutritionFormat = ReturnType<typeof useNutritionFormat>;
