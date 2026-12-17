import { useId, useState, type CSSProperties } from "react";
import { IonActionSheet, IonButton, IonIcon } from "@ionic/react";
import { waterGlass } from "../../../../components/icons/water-glass";
import { WATER_AMOUNTS_ML } from "../diet-store";
import type { NutritionFormat } from "../nutrition-format";
import { hapticPress, hapticSuccess } from "../nutrition-feedback";

interface WaterCardProps {
  waterMl: number;
  goalMl: number | null;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  /** Devuelve `false` si no se pudo guardar. */
  onAdd: (ml: number) => boolean | void;
  fmt: NutritionFormat;
}

const GLASS_ML = 250;
const MAX_GLASSES = 12;

/** Onda de 28 de periodo, más ancha que el vaso para poder mecerse sin dejar huecos. */
const WAVE = "q7 -3.4 14 0t14 0t14 0t14 0t14 0t14 0V34H-28Z";
const BACK_WAVE = "q7 3.2 14 0t14 0t14 0t14 0t14 0t14 0V34H-28Z";

/**
 * Vaso propio: el contorno siempre se ve; el agua vive recortada dentro y sube
 * cuando el botón tiene `is-filled`. El siguiente vaso por tomar lleva «+», así vacío, siguiente y
 * lleno se distinguen por forma y no solo por color.
 */
function Glass({ next }: { next: boolean }) {
  const clip = `wl-glass-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <svg viewBox="0 0 28 32" aria-hidden="true" className="wl-glass-icon">
      <clipPath id={clip}>
        <path d="M5.6 5h16.8l-1.5 20.6a2.2 2.2 0 0 1-2.2 2H9.3a2.2 2.2 0 0 1-2.2-2Z" />
      </clipPath>
      <path
        className="wl-glass-shape"
        d="M3 2.4h22l-1.8 24a3.8 3.8 0 0 1-3.8 3.5H8.6a3.8 3.8 0 0 1-3.8-3.5Z"
      />
      {next && <path className="wl-glass-plus" d="M14 12.2v8M10 16.2h8" />}
      <g clipPath={`url(#${clip})`}>
        <g className="wl-glass-water">
          <path className="wl-glass-wave is-back" d={`M-28 8.6${BACK_WAVE}`} />
          <path className="wl-glass-wave" d={`M-28 10.4${WAVE}`} />
        </g>
      </g>
      <path className="wl-glass-shine" d="M9.2 14.6l.7 8.4" />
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
  // Vasos que acaban de llenarse: se sirven uno tras otro, venga el agua de un
  // toque, de «Otra cantidad» o de las acciones rápidas.
  const [poured, setPoured] = useState({ from: full, to: full });
  if (poured.to !== full) setPoured({ from: Math.min(poured.to, full), to: full });
  const addGlass = () => {
    // Sin guardar no hay vaso lleno ni vibración de éxito.
    if (onAdd(GLASS_ML) === false) return;
    const reachesGoal =
      goalMl !== null && goalMl > 0 && !done && waterMl + GLASS_ML >= goalMl;
    if (reachesGoal) hapticSuccess();
    else hapticPress();
  };
  return (
    <section
      className={`wl-glass wl-diet-water${done ? " is-done" : ""}`}
      aria-labelledby="wl-diet-water-title"
    >
      <div className="wl-diet-water-head">
        <h2 id="wl-diet-water-title">
          <IonIcon icon={waterGlass} aria-hidden="true" /> {t("Agua de hoy")}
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
          const next = index === full;
          const pouring = filled && index >= poured.from;
          return (
            <li key={index}>
              <button
                type="button"
                className={`wl-diet-glass${filled ? " is-filled" : ""}${next ? " is-next" : ""}${pouring ? " is-pour" : ""}`}
                style={pouring ? ({ "--pour-delay": `${Math.min(index - poured.from, 3) * 40}ms` } as CSSProperties) : undefined}
                aria-pressed={filled}
                aria-label={
                  filled
                    ? t("Vaso {n}: tomado", { n: format(index + 1) })
                    : t("Vaso {n}: añadir 250 ml", { n: format(index + 1) })
                }
                disabled={filled}
                onClick={addGlass}
              >
                <Glass next={next} />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="wl-diet-water-foot">
        <p className="wl-diet-meta">
          {done
            ? t("Meta de agua cumplida.")
            : t("Cada vaso suma 250 ml.")}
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
