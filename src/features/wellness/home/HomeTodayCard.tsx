import { useEffect, useState } from "react";
import { IonButton, IonProgressBar, IonSkeletonText } from "@ionic/react";
import { GlassCard } from "../../../components/ia";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import type { HomeToday } from "./home-today";

/** Valor del día frente a su meta; `value` es `null` si el registro no se conoce. */
type Metric = { value: number | null; goal: number };

const ratio = (progress: Metric | null) =>
  progress && progress.value !== null && progress.goal > 0
    ? Math.min(1, Math.max(0, progress.value / progress.goal))
    : 0;

/**
 * Barra de Tu día. Monta en 0 y pasa al valor en el siguiente frame para que el
 * trazo de 600 ms (CSS en `home-v2.css`) se vea; con reduced motion, directo.
 */
function DayBar({ label, value, progress, tone }: { label: string; value: string; progress: Metric | null; tone: "water" | "kcal" }) {
  const { reducedMotion } = useMotionPrefs();
  const target = ratio(progress);
  const [shown, setShown] = useState(reducedMotion ? target : 0);
  useEffect(() => {
    if (reducedMotion) { setShown(target); return; }
    const frame = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(frame);
  }, [target, reducedMotion]);
  return (
    <div className={`hm2-metric hm2-metric-${tone}`}>
      <span className="hm2-metric-label">{label}</span>
      <IonProgressBar value={shown} aria-label={label} aria-valuetext={value} />
      <strong className="hm2-metric-value">{value}</strong>
    </div>
  );
}

/** Resumen del plan diario con los pasos, agua, kcal y racha registrados. */
export function HomeTodayCard({
  today,
  stepsUnavailable,
  statusMessage,
  onOpen,
  onRetry,
}: {
  today: HomeToday;
  stepsUnavailable: boolean;
  statusMessage?: string;
  onOpen: () => void;
  onRetry: () => void;
}) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const liters = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

  if (today.status === "loading") {
    return (
      <GlassCard as="section" className="hm2-today hm2-today-skeleton" aria-label={t("Tu plan de hoy")} aria-busy="true">
        <IonSkeletonText animated className="hm2-ring-skeleton" />
        <div>
          <IonSkeletonText animated style={{ width: "40%", height: 16 }} />
          <IonSkeletonText animated style={{ width: "100%", height: 10, marginTop: 14 }} />
          <IonSkeletonText animated style={{ width: "100%", height: 10, marginTop: 10 }} />
        </div>
      </GlassCard>
    );
  }

  if (today.status === "unavailable") {
    return (
      <GlassCard as="section" className="hm2-today hm2-today-state" aria-labelledby="hm2-today-title">
        <div>
          <h2 id="hm2-today-title">{t("Tu plan de hoy")}</h2>
          <p role="status">{statusMessage ?? t("Día del plan no disponible")}</p>
        </div>
        <IonButton fill="clear" size="small" className="hm2-link-button" onClick={onRetry}>{t("Reintentar")}</IonButton>
      </GlassCard>
    );
  }

  const steps = today.steps;
  // Registro desconocido: se muestra la meta verificada con "—" en lugar de un 0 falso.
  const water = today.water
    ? t("{value} / {goal} L", {
      value: today.water.value === null ? "—" : liters.format(today.water.value / 1000),
      goal: liters.format(today.water.goal / 1000),
    })
    : "—";
  const kcal = today.kcal
    ? t("{value} / {goal}", {
      value: today.kcal.value === null ? "—" : whole.format(today.kcal.value),
      goal: whole.format(today.kcal.goal),
    })
    : "—";
  const stepsText = steps
    ? t("{done} de {total} pasos", { done: whole.format(steps.value), total: whole.format(steps.goal) })
    : t("Pasos no disponibles");

  return (
    <GlassCard as="section" className="hm2-today hm2-today-ready" aria-labelledby="hm2-today-title">
      <IonButton fill="clear" className="hm2-today-hit" onClick={onOpen} aria-label={`${t("Tu plan de hoy")}: ${stepsText}. ${t("Abrir protocolo de hoy")}`} />
      <div className="hm2-today-body">
        <div className="hm2-today-head">
          <h2 id="hm2-today-title">{t("Tu plan de hoy")}</h2>
          <span className="hm2-plan-step-count" aria-hidden="true">{steps ? `${whole.format(steps.value)}/${whole.format(steps.goal)}` : "—"}</span>
          {today.streak !== null && today.streak > 0 && (
            <span className="hm2-streak">{t("Racha {count}", { count: whole.format(today.streak) })}</span>
          )}
        </div>
        <IonProgressBar className="hm2-plan-progress" value={ratio(steps)} aria-label={t("Pasos del protocolo")} aria-valuetext={stepsText} />
        <div className="hm2-metrics">
          <DayBar label={t("Agua")} value={water} progress={today.water} tone="water" />
          <DayBar label={t("Kcal")} value={kcal} progress={today.kcal} tone="kcal" />
        </div>
        {stepsUnavailable && <p className="hm2-note" role="status">{t("No pudimos cargar tus pasos de hoy.")}</p>}
        {today.paused && <p className="hm2-note" role="status">{t("Plan en pausa")}</p>}
      </div>
    </GlassCard>
  );
}
