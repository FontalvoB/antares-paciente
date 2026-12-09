import { IonSegment, IonSegmentButton, IonLabel } from "@ionic/react";
import { useI18n } from "../../../../i18n/I18nContext";
import { isNutritionTab } from "../nutrition-tab";
import type { NutritionTab } from "../nutrition-tab";

const LABELS: Record<NutritionTab, string> = {
  hoy: "Hoy",
  plan: "Plan",
  historial: "Historial",
};

/** Segmented Hoy/Plan/Historial (HIG: ≤ 5 segmentos de ancho igual). */
export function NutritionTabs({
  value,
  onChange,
}: {
  value: NutritionTab;
  onChange: (tab: NutritionTab) => void;
}) {
  const { t } = useI18n();
  return (
    <IonSegment
      className="wl-diet-tabs"
      value={value}
      aria-label={t("Secciones de Nutrición")}
      onIonChange={(event) => {
        const next = event.detail.value;
        if (isNutritionTab(next)) onChange(next);
      }}
    >
      {(Object.keys(LABELS) as NutritionTab[]).map((tab) => (
        <IonSegmentButton
          key={tab}
          value={tab}
          id={`wl-diet-tab-${tab}`}
          aria-controls="wl-diet-panel"
        >
          <IonLabel>{t(LABELS[tab])}</IonLabel>
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}
