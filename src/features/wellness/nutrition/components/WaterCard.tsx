import { useId, useRef, useState, type CSSProperties } from "react";
import { IonActionSheet, IonButton, IonIcon } from "@ionic/react";
import { waterGlass } from "../../../../components/icons/water-glass";
import { WATER_AMOUNTS_ML } from "../diet-store";
import type { NutritionFormat } from "../nutrition-format";
import { hapticPress, hapticSuccess } from "../nutrition-feedback";
import { useInScrollView } from "../../home/useInScrollView";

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

/** Pausa entre un vaso y el siguiente al llenar varios de un toque. */
const POUR_STEP_MS = 55;

/**
 * Onda de 28 de periodo, de x = -56 a 56: cubre el vaso (5,6–22,4) en todo el
 * recorrido del bucle (0–28) más el vaivén del vertido (hasta ±18).
 */
const WAVE = "q7 -4.8 14 0t14 0t14 0t14 0t14 0t14 0t14 0t14 0V34H-56Z";
const BACK_WAVE = "q7 4.2 14 0t14 0t14 0t14 0t14 0t14 0t14 0t14 0V34H-56Z";

/**
 * Vaso propio: el contorno siempre se ve; el agua vive recortada dentro y sube
 * cuando el botón tiene `is-filled`. El siguiente vaso por tomar lleva «+», así vacío, siguiente y
 * lleno se distinguen por forma y no solo por color. Cada onda va en su propio
 * grupo: el grupo se mece al servir (`is-pour`) y el trazo ondula en bucle, así
 * una animación no pisa a la otra.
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
          <g className="wl-glass-slosh is-back">
            <path className="wl-glass-wave is-back" d={`M-56 8.8${BACK_WAVE}`} />
          </g>
          <g className="wl-glass-slosh">
            <path className="wl-glass-wave" d={`M-56 10.6${WAVE}`} />
          </g>
        </g>
      </g>
      <path className="wl-glass-shine" d="M9.2 14.6l.7 8.4" />
    </svg>
  );
}

/**
 * Agua de hoy como vasos de 250 ml: tocar un vaso vacío llena todos hasta él
 * en un solo registro (un aviso y un «Deshacer»). «Otra cantidad» abre las
 * demás medidas.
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
  // El agua ondula solo con la tarjeta a la vista (hasta 24 animaciones SVG).
  const sectionRef = useRef<HTMLElement>(null);
  const noContent = useRef<HTMLIonContentElement>(null);
  const inView = useInScrollView(noContent, sectionRef);
  /** Vasos que faltan para llegar al vaso `index` (incluido). */
  const glassesTo = (index: number) => index + 1 - full;
  const fillTo = (index: number) => {
    // Se suma lo que falta hasta ese vaso, no `n × 250 − agua`: con restos de
    // 150 ml esa resta podría quedar por debajo del mínimo de un registro.
    const amount = glassesTo(index) * GLASS_ML;
    // Sin guardar no hay vaso lleno ni vibración de éxito.
    if (onAdd(amount) === false) return;
    const reachesGoal =
      goalMl !== null && goalMl > 0 && !done && waterMl + amount >= goalMl;
    if (reachesGoal) hapticSuccess();
    else hapticPress();
  };
  return (
    <section
      ref={sectionRef}
      className={`wl-glass wl-diet-water${done ? " is-done" : ""}${inView ? "" : " is-offscreen"}`}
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
          // `--glass` desfasa la onda de cada vaso; va siempre (no solo al servir)
          // para que la onda no salte cuando el vaso deja de estar `is-pour`.
          const style = {
            "--glass": index,
            ...(pouring ? { "--pour-delay": `${(index - poured.from) * POUR_STEP_MS}ms` } : {}),
          } as CSSProperties;
          return (
            <li key={index}>
              <button
                type="button"
                className={`wl-diet-glass${filled ? " is-filled" : ""}${next ? " is-next" : ""}${pouring ? " is-pour" : ""}`}
                style={style}
                aria-pressed={filled}
                aria-label={
                  filled
                    ? t("Vaso {n}: tomado", { n: format(index + 1) })
                    : t("Vaso {n}: añadir {amount}", {
                        n: format(index + 1),
                        amount: ml(glassesTo(index) * GLASS_ML),
                      })
                }
                disabled={filled}
                onClick={() => fillTo(index)}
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
            : t("Cada vaso registra 250 ml. Toca el total que llevas hoy.")}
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
