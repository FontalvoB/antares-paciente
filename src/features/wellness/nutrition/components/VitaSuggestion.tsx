import { IonButton } from "@ionic/react";
import pearlSrc from "../../../../assets/home-v2/pearl-home.webp";
import type { DietSuggestion } from "../nutrition-suggestion";
import type { NutritionFormat } from "../nutrition-format";

interface VitaSuggestionProps {
  suggestion: DietSuggestion;
  onAccept: () => void;
  onDismiss: () => void;
  fmt: NutritionFormat;
}

/** Una sola sugerencia, basada en datos del día y descartable. Sin dosis ni diagnóstico. */
export function VitaSuggestion({
  suggestion,
  onAccept,
  onDismiss,
  fmt,
}: VitaSuggestionProps) {
  const { t, format, ml } = fmt;
  const text =
    suggestion.kind === "protein"
      ? t(
          "Te faltan {gap} g de proteína hoy. Tu {meal} del plan aporta {protein} g.",
          {
            gap: format(suggestion.gapG),
            meal: t(suggestion.mealLabel).toLowerCase(),
            protein: format(suggestion.mealProteinG),
          },
        )
      : t("Llevas menos de la mitad del agua de hoy. Te faltan {amount}.", {
          amount: ml(suggestion.remainingMl),
        });
  return (
    <aside className="wl-diet-vita" aria-labelledby="wl-diet-vita-title">
      <img className="wl-diet-vita-orb" src={pearlSrc} alt="" />
      <div>
        <h2 id="wl-diet-vita-title" className="wl-diet-vita-title">
          {t("Sugerencia de Vita")}
        </h2>
        <p>{text}</p>
        <div className="wl-diet-vita-actions">
          <IonButton size="small" onClick={onAccept}>
            {suggestion.kind === "protein"
              ? t("Ver {meal}", { meal: t(suggestion.mealLabel).toLowerCase() })
              : t("Sumar 250 ml de agua")}
          </IonButton>
          <IonButton size="small" fill="clear" onClick={onDismiss}>
            {t("Ahora no")}
          </IonButton>
        </div>
      </div>
    </aside>
  );
}
