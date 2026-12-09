import {
  IonActionSheet,
  IonButton,
  IonIcon,
  IonProgressBar,
} from "@ionic/react";
import { waterOutline } from "ionicons/icons";
import { WATER_AMOUNTS_ML } from "../diet-store";
import type { NutritionFormat } from "../nutrition-format";

interface WaterCardProps {
  waterMl: number;
  goalMl: number | null;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onAdd: (ml: number) => void;
  fmt: NutritionFormat;
}

/** Agua de hoy: progreso + "Otra cantidad" (alternativa accesible al mantener pulsado). */
export function WaterCard({
  waterMl,
  goalMl,
  menuOpen,
  onMenuOpenChange,
  onAdd,
  fmt,
}: WaterCardProps) {
  const { t, format, ml } = fmt;
  return (
    <section
      className="wl-glass wl-diet-water"
      aria-labelledby="wl-diet-water-title"
    >
      <div className="wl-diet-water-head">
        <h2 id="wl-diet-water-title">
          <IonIcon icon={waterOutline} aria-hidden="true" /> {t("Agua de hoy")}
        </h2>
        <IonButton
          fill="clear"
          size="small"
          onClick={() => onMenuOpenChange(true)}
        >
          {t("Otra cantidad")}
        </IonButton>
      </div>
      {goalMl !== null && (
        <>
          <p role="status" className="wl-num">
            {t("{amount} de {goal} ml", {
              amount: format(waterMl),
              goal: format(goalMl),
            })}
          </p>
          <IonProgressBar
            aria-label={t("Progreso de agua")}
            value={goalMl > 0 ? Math.min(1, waterMl / goalMl) : 0}
          />
        </>
      )}
      <IonActionSheet
        isOpen={menuOpen}
        header={t("Agregar agua")}
        onDidDismiss={() => onMenuOpenChange(false)}
        buttons={[
          ...WATER_AMOUNTS_ML.map((amount) => ({
            text: ml(amount),
            handler: () => onAdd(amount),
          })),
          { text: t("Cancelar"), role: "cancel" },
        ]}
      />
    </section>
  );
}
