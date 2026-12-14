import { IonSkeletonText } from "@ionic/react";
import type { DietMacros } from "../diet-plan";
import type { NutritionFormat } from "../nutrition-format";
import { foodArt, MACRO_FOOD } from "../food-art";

const RING_RADIUS = 44;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const MACROS = [
  { key: "proteinG", label: "Proteína", tone: "protein" },
  { key: "carbsG", label: "Carbohidratos", tone: "carbs" },
  { key: "fatG", label: "Grasas", tone: "fat" },
] as const;

const ratio = (value: number, goal: number) =>
  goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;

interface TodaySummaryProps {
  consumed: Partial<DietMacros>;
  goal?: DietMacros;
  loading: boolean;
  /** Mensaje cuando no hay metas (bloqueado, sin día, etc.). */
  unavailable?: string;
  /** Línea pequeña del héroe: fase y día del plan (ya localizada). */
  kicker?: string;
  /** Meta de fibra del día (g) y fibra medida en fotos/registros manuales. */
  fiber?: { goal: number; measured?: number };
  fmt: NutritionFormat;
}

/**
 * N9 · Héroe del día: una frase humana («Te quedan 824 kcal»), el anillo como
 * protagonista y cuatro barras (proteína, carbohidratos, grasas y fibra).
 */
export function TodaySummary({
  consumed,
  goal,
  loading,
  unavailable,
  kicker,
  fiber,
  fmt,
}: TodaySummaryProps) {
  const { t, format, energy } = fmt;
  if (loading) {
    return (
      <section
        className="wl-glass wl-diet-summary"
        aria-busy="true"
        aria-label={t("Consultando el plan…")}
      >
        <IonSkeletonText animated className="wl-diet-hero-skeleton" />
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
  const kcal = consumed.kcal == null ? undefined : Math.round(consumed.kcal);
  const remaining = goal && kcal != null ? Math.round(goal.kcal) - kcal : 0;
  const over = Boolean(goal && remaining < 0);
  const progress = goal && consumed.kcal != null ? ratio(consumed.kcal, goal.kcal) : 0;
  const headline =
    kcal == null
      ? t("Hay comidas sin datos de energía")
      : !goal
        ? t("{kcal} registradas hoy", { kcal: energy(kcal) })
        : over
          ? t("{kcal} por encima de tu meta", { kcal: energy(-remaining) })
          : remaining === 0
            ? t("Meta del día cumplida")
            : t("Te quedan {kcal}", { kcal: energy(remaining) });
  return (
    <section
      className={`wl-glass wl-diet-summary${over ? " is-over" : ""}`}
      aria-labelledby="wl-diet-summary-title"
      data-vita-target="nutrition.summary"
    >
      <header className="wl-diet-hero-head">
        {kicker && <p className="wl-diet-hero-kicker">{kicker}</p>}
        <h2 id="wl-diet-summary-title" className="wl-diet-hero-title">
          {headline}
        </h2>
      </header>
      {kcal != null && (
        <div
          className="wl-diet-ring"
          role="img"
          aria-label={
            goal
              ? t("{consumed} de {goal} kcal consumidas", {
                  consumed: format(kcal),
                  goal: format(Math.round(goal.kcal)),
                })
              : t("{consumed} kcal consumidas", { consumed: format(kcal) })
          }
        >
          <svg viewBox="0 0 100 100" aria-hidden="true">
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
            <strong>{format(kcal)}</strong>
            {goal && (
              <small>
                {t("de {goal} kcal", { goal: format(Math.round(goal.kcal)) })}
              </small>
            )}
          </span>
        </div>
      )}
      {goal ? (
        <div className="wl-diet-macros">
          {MACROS.map(({ key, label, tone }) => (
            <div key={key} className={`wl-diet-macro is-${tone}`}>
              <MacroIcon code={MACRO_FOOD[key]} />
              <div className="wl-diet-macro-row">
                <span>{t(label)}</span>
                <span className="wl-num">
                  {consumed[key] == null
                    ? t("Sin dato")
                    : t("{value} / {goal} g", {
                        value: format(Math.round(consumed[key])),
                        goal: format(Math.round(goal[key])),
                      })}
                </span>
              </div>
              {consumed[key] != null && (
                <span className="wl-diet-bar" aria-hidden="true">
                  <span
                    style={{
                      transform: `scaleX(${ratio(consumed[key], goal[key])})`,
                    }}
                  />
                </span>
              )}
            </div>
          ))}
          {fiber && (
            // La fibra solo se mide en fotos y registros manuales: sin medición
            // se muestra la meta, no un 0 engañoso.
            <div className="wl-diet-macro is-fiber">
              <MacroIcon code={MACRO_FOOD.fiberG} />
              <div className="wl-diet-macro-row">
                <span>{t("Fibra")}</span>
                <span className="wl-num">
                  {fiber.measured !== undefined
                    ? t("{value} / {goal} g", {
                        value: format(Math.round(fiber.measured)),
                        goal: format(Math.round(fiber.goal)),
                      })
                    : t("Meta {goal} g", {
                        goal: format(Math.round(fiber.goal)),
                      })}
                </span>
              </div>
              {fiber.measured != null && (
                <span className="wl-diet-bar" aria-hidden="true">
                  <span
                    style={{
                      transform: `scaleX(${ratio(fiber.measured ?? 0, fiber.goal)})`,
                    }}
                  />
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="wl-diet-macros-empty" role="status">
          {unavailable}
        </p>
      )}
    </section>
  );
}

/** N10: ícono 3D del alimento que representa el macro (decorativo). */
function MacroIcon({ code }: { code: string }) {
  const src = foodArt(code);
  return src ? (
    <img className="wl-diet-macro-icon" src={src} alt="" aria-hidden="true" />
  ) : (
    <span className="wl-diet-macro-icon" aria-hidden="true" />
  );
}
