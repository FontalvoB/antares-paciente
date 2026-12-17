import { useRef } from "react";
import { IonIcon } from "@ionic/react";
import { cameraOutline, createOutline, flaskOutline } from "ionicons/icons";
import { waterGlass } from "../../../../components/icons/water-glass";
import { useI18n } from "../../../../i18n/I18nContext";
import { hapticPress } from "../nutrition-feedback";
import { usePilotControl } from "../../vita/pilot";

const LONG_PRESS_MS = 500;

interface QuickActionsProps {
  online: boolean;
  /** Sin comida pendiente, Foto y Manual no tienen destino (se corrige en Historial). */
  noPendingMeal: boolean;
  onPhoto: () => void;
  onManual: () => void;
  onWater: () => void;
  /** Mantener pulsado +250 ml abre las cantidades (alternativa visible en la tarjeta de agua). */
  onWaterMenu: () => void;
  /** Abre el sheet de suplemento (AWA-209); sin él, la ficha no aparece. */
  onSupplement?: () => void;
}

/**
 * Acciones rápidas de Hoy: Foto, Manual, +250 ml y, si la cuenta puede
 * gestionar medicamentos, Suplemento (AWA-209).
 */
export function QuickActions({
  online,
  noPendingMeal,
  onPhoto,
  onManual,
  onWater,
  onWaterMenu,
  onSupplement,
}: QuickActionsProps) {
  const { t } = useI18n();
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const entryRef = usePilotControl("nutrition.entry", onManual, () =>
    Boolean(document.querySelector("ion-modal.wl-diet-modal.show-modal")));

  const cancelPress = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const startPress = () => {
    longPressed.current = false;
    cancelPress();
    timer.current = window.setTimeout(() => {
      longPressed.current = true;
      hapticPress();
      onWaterMenu();
    }, LONG_PRESS_MS);
  };

  return (
    <div className="wl-diet-quick">
      <div
        className="wl-diet-quick-row"
        role="group"
        aria-label={t("Registrar rápido")}
      >
        <button
          type="button"
          className="wl-diet-quick-action wl-press"
          disabled={!online || noPendingMeal}
          aria-describedby={!online ? "wl-diet-offline" : undefined}
          onClick={() => {
            hapticPress();
            onPhoto();
          }}
        >
          <IonIcon icon={cameraOutline} aria-hidden="true" />
          <span>{t("Foto")}</span>
        </button>
        <button
          type="button"
          className="wl-diet-quick-action wl-press"
          disabled={noPendingMeal}
            ref={entryRef}
          onClick={() => {
            hapticPress();
            onManual();
          }}
        >
          <IonIcon icon={createOutline} aria-hidden="true" />
          <span>{t("Manual")}</span>
        </button>
        <button
          type="button"
          className="wl-diet-quick-action wl-press"
          aria-label={t("+250 ml de agua")}
          onPointerDown={startPress}
          onPointerUp={cancelPress}
          onPointerLeave={cancelPress}
          onPointerCancel={cancelPress}
          onContextMenu={(event) => {
            event.preventDefault();
            cancelPress();
            onWaterMenu();
          }}
          onClick={() => {
            if (longPressed.current) {
              longPressed.current = false;
              return;
            }
            hapticPress();
            onWater();
          }}
        >
          <IonIcon icon={waterGlass} aria-hidden="true" />
          <span>{t("+250 ml")}</span>
        </button>
        {onSupplement && (
          <button
            type="button"
            className="wl-diet-quick-action wl-press"
            onClick={() => {
              hapticPress();
              onSupplement();
            }}
          >
            <IonIcon icon={flaskOutline} aria-hidden="true" />
            <span>{t("Suplemento")}</span>
          </button>
        )}
      </div>
      {!online && (
        <p id="wl-diet-offline" className="wl-diet-offline" role="status">
          {t("Sin conexión. Vuelve a intentarlo cuando tengas red.")}
        </p>
      )}
    </div>
  );
}
