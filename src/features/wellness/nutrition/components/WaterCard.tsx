import { IonActionSheet, IonButton, IonIcon } from "@ionic/react";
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

const GLASS_ML = 250;
const MAX_GLASSES = 12;

/** Vaso dibujado: el relleno sube con `filled` (solo transform). */
function Glass({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 28"
      width="24"
      height="28"
      aria-hidden="true"
      className="wl-glass-icon"
    >
      <path
        className="wl-glass-shape"
        d="M3 2h18l-2.2 22.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8L3 2z"
      />
      <path
        className={`wl-glass-fill${filled ? " is-filled" : ""}`}
        d="M4.6 9h14.8l-1.6 15a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L4.6 9z"
      />
    </svg>
  );
}

/**
 * Agua de hoy como vasos de 250 ml: tocar un vaso vacío suma uno (el
 * siguiente se llena). «Otra cantidad» abre las demás medidas.
 */
export function WaterCard({
  waterMl,
  goalMl,
  menuOpen,
  onMenuOpenChange,
  onAdd,
  fmt,
}: WaterCardProps) {
  const { t, format, ml } = fmt;
  const liters = (value: number) =>
    new Intl.NumberFormat(fmt.locale, { maximumFractionDigits: 1 }).format(
      value / 1000,
    );
  const total = goalMl
    ? Math.min(MAX_GLASSES, Math.max(4, Math.ceil(goalMl / GLASS_ML)))
    : 8;
  const done = goalMl !== null && goalMl > 0 && waterMl >= goalMl;
  // Con la meta cumplida se llenan todos, aunque no sea múltiplo de 250 ml.
  const full = done ? total : Math.min(total, Math.floor(waterMl / GLASS_ML));
  return (
    <section
      className={`wl-glass wl-diet-water${done ? " is-done" : ""}`}
      aria-labelledby="wl-diet-water-title"
    >
      <div className="wl-diet-water-head">
        <h2 id="wl-diet-water-title">
          <IonIcon icon={waterOutline} aria-hidden="true" /> {t("Agua de hoy")}
        </h2>
        <p role="status" className="wl-num wl-diet-water-amount">
          {goalMl !== null
            ? t("{amount} de {goal} L", {
                amount: liters(waterMl),
                goal: liters(goalMl),
              })
            : t("{amount} L", { amount: liters(waterMl) })}
        </p>
      </div>
      <ol className="wl-diet-glasses" aria-label={t("Vasos de agua de 250 ml")}>
        {Array.from({ length: total }, (_, index) => {
          const filled = index < full;
          return (
            <li key={index}>
              <button
                type="button"
                className={`wl-diet-glass${filled ? " is-filled" : ""}`}
                aria-pressed={filled}
                aria-label={
                  filled
                    ? t("Vaso {n}: tomado", { n: format(index + 1) })
                    : t("Vaso {n}: añadir 250 ml", { n: format(index + 1) })
                }
                disabled={filled}
                onClick={() => onAdd(GLASS_ML)}
              >
                <Glass filled={filled} />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="wl-diet-water-foot">
        <p className="wl-diet-meta">
          {done
            ? t("Meta de agua cumplida.")
            : t("Toca un vaso para sumar 250 ml.")}
        </p>
        <IonButton
          fill="clear"
          size="small"
          onClick={() => onMenuOpenChange(true)}
        >
          {t("Otra cantidad")}
        </IonButton>
      </div>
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
