import type { ReactNode } from "react";
import { IonIcon, IonSkeletonText } from "@ionic/react";
import { alertCircleOutline } from "ionicons/icons";
import type { DietMacros } from "../diet-plan";
import type { NutritionFormat } from "../nutrition-format";

const RING_RADIUS = 42;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const MACROS = [
  { key: "proteinG", label: "Proteína", tone: "protein" },
  { key: "carbsG", label: "Carbohidratos", tone: "carbs" },
  { key: "fatG", label: "Grasas", tone: "fat" },
] as const;

const ratio = (value: number, goal: number) =>
  goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;

interface TodaySummaryProps {
  consumed: DietMacros;
  goal?: DietMacros;
  /** Energía del menú del día (para comparar con lo consumido). */
  menuKcal?: number;
  loading: boolean;
  /** Mensaje cuando no hay metas (bloqueado, sin día, etc.). */
  unavailable?: string;
  fmt: NutritionFormat;
  /** Metas complementarias (p. ej. fibra) que viven dentro de la tarjeta. */
  extra?: ReactNode;
}

/** Resumen del día: anillo de kcal (SVG propio) + barras de macros (solo transform). */
export function TodaySummary({
  consumed,
  goal,
  menuKcal,
  loading,
  unavailable,
  fmt,
  extra,
}: TodaySummaryProps) {
  const { t, format, energy } = fmt;
  if (loading) {
    return (
      <section
        className="wl-glass wl-diet-summary"
        aria-busy="true"
        aria-label={t("Consultando el plan…")}
      >
        <IonSkeletonText animated className="wl-diet-ring-skeleton" />
        <div className="wl-diet-macros">
          {MACROS.map(({ key }) => (
            <IonSkeletonText
              key={key}
              animated
              className="wl-diet-macro-skeleton"
            />
          ))}
        </div>
        <p className="wl-sr-only" role="status">
          {t("Consultando el plan…")}
        </p>
      </section>
    );
  }
  const over = Boolean(goal && consumed.kcal > goal.kcal);
  const progress = goal ? ratio(consumed.kcal, goal.kcal) : 0;
  return (
    <section
      className={`wl-glass wl-diet-summary${over ? " is-over" : ""}`}
      aria-labelledby="wl-diet-summary-title"
    >
      <h2 id="wl-diet-summary-title" className="wl-sr-only">
        {t("Resumen del día")}
      </h2>
      <div
        className="wl-diet-ring"
        role="img"
        aria-label={
          goal
            ? t("{consumed} de {goal} kcal consumidas", {
                consumed: format(Math.round(consumed.kcal)),
                goal: format(Math.round(goal.kcal)),
              })
            : t("{consumed} kcal consumidas", {
                consumed: format(Math.round(consumed.kcal)),
              })
        }
      >
        <svg viewBox="0 0 100 100" width="100" height="100" aria-hidden="true">
          <circle
            className="wl-diet-ring-track"
            cx="50"
            cy="50"
            r={RING_RADIUS}
          />
          <circle
            className="wl-diet-ring-value"
            cx="50"
            cy="50"
            r={RING_RADIUS}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - progress)}
          />
        </svg>
        <span className="wl-diet-ring-label" aria-hidden="true">
          <strong>{format(Math.round(consumed.kcal))}</strong>
          {goal && (
            <small>
              {t("de {goal} kcal", { goal: format(Math.round(goal.kcal)) })}
            </small>
          )}
        </span>
      </div>
      <div className="wl-diet-macros">
        {goal ? (
          MACROS.map(({ key, label, tone }) => (
            <div key={key} className={`wl-diet-macro is-${tone}`}>
              <div className="wl-diet-macro-row">
                <span>{t(label)}</span>
                <span className="wl-num">
                  {t("{value} / {goal} g", {
                    value: format(Math.round(consumed[key])),
                    goal: format(Math.round(goal[key])),
                  })}
                </span>
              </div>
              <span className="wl-diet-bar" aria-hidden="true">
                <span
                  style={{
                    transform: `scaleX(${ratio(consumed[key], goal[key])})`,
                  }}
                />
              </span>
            </div>
          ))
        ) : (
          <p role="status">{unavailable}</p>
        )}
      </div>
      {(goal || menuKcal !== undefined || extra) && (
        // Pase 2: metas complementarias en una franja bajo anillo y barras.
        <div className="wl-diet-summary-meta">
          {goal && (
            // El anillo ya muestra la meta ("de 2.060 kcal"): solo para lector.
            <p className="wl-diet-meta wl-sr-only">
              {t("Meta diaria: {energy}", { energy: energy(goal.kcal) })}
            </p>
          )}
          {menuKcal !== undefined && (
            <p className="wl-diet-meta">
              {t("Energía del menú")}: {energy(menuKcal)}
            </p>
          )}
          {extra}
        </div>
      )}
      {over && (
        <p className="wl-diet-over" role="status">
          <IonIcon icon={alertCircleOutline} aria-hidden="true" />{" "}
          {t("Por encima de tu objetivo")}
        </p>
      )}
    </section>
  );
}
