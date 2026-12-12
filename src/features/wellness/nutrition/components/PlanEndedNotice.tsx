import { IonIcon } from "@ionic/react";
import { checkmarkDoneCircleOutline } from "ionicons/icons";
import type { NutritionFormat } from "../nutrition-format";

/**
 * Aviso de plan de 30 días terminado (N5). Sin botón de renovar: el equipo
 * prepara el siguiente plan en el ERP. «Hoy» sigue con el menú del motor.
 */
export function PlanEndedNotice({ fmt }: { fmt: NutritionFormat }) {
  const { t } = fmt;
  return (
    <section
      className="wl-diet-ended"
      role="status"
      aria-labelledby="wl-diet-ended-title"
    >
      <IonIcon icon={checkmarkDoneCircleOutline} aria-hidden="true" />
      <div>
        <h2 id="wl-diet-ended-title">{t("Plan de 30 días terminado")}</h2>
        <p>
          {t(
            "Tu equipo prepara el siguiente. Mientras tanto, sigues con tu menú diario.",
          )}
        </p>
      </div>
    </section>
  );
}
