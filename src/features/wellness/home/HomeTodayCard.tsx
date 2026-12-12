import { HomeSectionTitle } from "./HomeSectionTitle";
import { useEffect, useState, type ReactNode } from "react";
import { IonBadge, IonButton, IonIcon, IonProgressBar, IonSkeletonText } from "@ionic/react";
import { arrowForward, calendarOutline, chevronForward, flagOutline, flameOutline, trophyOutline, waterOutline } from "ionicons/icons";
import { GlassCard, ProgressRing } from "../../../components/ia";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import type { HomeToday } from "./home-today";
import { HomeProtocolSteps } from "./HomeProtocolSteps";
import { WellnessProgress } from "./WellnessPlanOverview";
import "./home-plan-hero.css";

/** Valor del día frente a su meta; `value` es `null` si el registro no se conoce. */
type Metric = { value: number | null; goal: number };

const ratio = (progress: Metric | null) =>
  progress && progress.value !== null && progress.goal > 0
    ? Math.min(1, Math.max(0, progress.value / progress.goal))
    : 0;

/**
 * Barra de agua o kcal. Monta en 0 y pasa al valor en el siguiente frame para
 * que el trazo de 600 ms (CSS en `home-v2.css`) se vea; con reduced motion, directo.
 */
function DayBar({ icon, label, value, progress, tone }: { icon: string; label: string; value: string; progress: Metric | null; tone: "water" | "kcal" }) {
  const { reducedMotion } = useMotionPrefs();
  const target = ratio(progress);
  const [shown, setShown] = useState(reducedMotion ? target : 0);
  useEffect(() => {
    if (reducedMotion) { setShown(target); return; }
    const frame = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(frame);
  }, [target, reducedMotion]);
  return (
    <span className={`hm2-metric hm2-metric-${tone}`}>
      <span className="hm2-metric-label"><IonIcon icon={icon} aria-hidden="true" />{label}</span>
      <IonProgressBar value={shown} aria-label={label} aria-valuetext={value} />
      <strong className="hm2-metric-value">{value}</strong>
    </span>
  );
}

export function HomeDayMetrics({ water, kcal, waterText, kcalText, onOpen }: {
  water: Metric | null;
  kcal: Metric | null;
  waterText: string;
  kcalText: string;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  return (
    <IonButton fill="clear" className="hm2-day-metrics" onClick={onOpen}
      aria-label={`${t("Agua")}: ${waterText}. ${t("Kcal")}: ${kcalText}. ${t("Abrir Nutrición de hoy")}`}>
      <span className="hm2-day-metrics-grid" aria-hidden="true">
        <DayBar icon={waterOutline} label={t("Agua")} value={waterText} progress={water} tone="water" />
        <DayBar icon={flameOutline} label={t("Kcal")} value={kcalText} progress={kcal} tone="kcal" />
      </span>
      <IonIcon className="hm2-day-metrics-chevron" icon={chevronForward} aria-hidden="true" />
    </IonButton>
  );
}

/**
 * Resumen del plan en Inicio (AWA-214): tarjeta lavanda con el día y la semana
 * del programa, el objetivo verificado, las actividades de hoy, los cinco pasos
 * reales del protocolo y "Tu Progreso" del año. Lo que no se conoce no se pinta
 * con un valor inventado.
 */
export function HomeTodayCard({
  today,
  totalDays,
  goal,
  motorPlan,
  stepsUnavailable,
  statusMessage,
  onOpen,
  onOpenStep,
  onRetry,
  trailing,
  onOpenMetrics,
}: {
  today: HomeToday;
  /** Duración del programa (denominador del día y la semana). */
  totalDays: number;
  /** Clave i18n del objetivo verificado; `null` si no se puede confirmar para esta cuenta. */
  goal: string | null;
  /** El plan viene del Motor 365 (si no, del plan local). */
  motorPlan: boolean;
  stepsUnavailable: boolean;
  statusMessage?: string;
  onOpen: () => void;
  onOpenStep: (screen: Screen) => void;
  onRetry: () => void;
  trailing?: ReactNode;
  onOpenMetrics: () => void;
}) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const liters = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

  if (today.status === "loading") {
    return (
      <GlassCard as="section" className="hm2-hero hm2-hero-skeleton" aria-label={t("Tu plan de hoy")} aria-busy="true">
        <div className="hm2-hero-chips">
          <div className="hm2-hero-chip-list">
            <IonSkeletonText animated className="hm2-hero-skeleton-chip" />
          </div>
          {trailing}
        </div>
        <div className="hm2-hero-main">
          <div className="hm2-hero-goal">
            <IonSkeletonText animated style={{ width: "45%", height: 12 }} />
            <IonSkeletonText animated style={{ width: "80%", height: 26, marginTop: 8 }} />
          </div>
          <div className="hm2-hero-ring-col">
            <IonSkeletonText animated className="hm2-hero-skeleton-ring" />
            <IonSkeletonText animated className="hm2-hero-skeleton-caption" />
          </div>
        </div>
        <IonSkeletonText animated style={{ width: "100%", height: 56, marginTop: 16, borderRadius: 16 }} />
      </GlassCard>
    );
  }

  if (today.status === "unavailable") {
    return (
      <GlassCard as="section" className="hm2-hero hm2-hero-state" aria-labelledby="hm2-today-title">
        <div>
          <HomeSectionTitle id="hm2-today-title" icon={calendarOutline}>{t("Tu plan de hoy")}</HomeSectionTitle>
          <p role="status">{statusMessage ?? t("Día del plan no disponible")}</p>
        </div>
        <IonButton fill="clear" size="small" className="hm2-link-button" onClick={onRetry}>{t("Reintentar")}</IonButton>
      </GlassCard>
    );
  }

  const steps = today.steps;
  const day = today.day;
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
  const stepsCount = steps ? `${whole.format(steps.value)}/${whole.format(steps.goal)}` : "—";
  const hasMetrics = Boolean(today.water || today.kcal);

  return (
    <>
      <div className="hm2-section-head">
        <HomeSectionTitle id="hm2-today-title" icon={calendarOutline}>{t("Tu plan de hoy")}</HomeSectionTitle>
      </div>
      <GlassCard as="section" className="hm2-hero" aria-labelledby="hm2-today-title" data-paused={today.paused || undefined}>
        <div className="hm2-hero-chips">
          <div className="hm2-hero-chip-list">
            <IonBadge className="hm2-hero-chip hm2-hero-day">
              <IonIcon icon={flagOutline} aria-hidden="true" />
              {day === null
                ? t("Día del plan no disponible")
                : t("Día {day} de {total}", { day: whole.format(day), total: whole.format(totalDays) })}
            </IonBadge>
            {day !== null && (
              <IonBadge className="hm2-hero-chip hm2-hero-week">
                {t("Semana {week} de {total}", {
                  week: whole.format(Math.ceil(day / 7)),
                  total: whole.format(Math.ceil(totalDays / 7)),
                })}
              </IonBadge>
            )}
          </div>
          {trailing}
        </div>

        <div className="hm2-hero-main">
          <div className="hm2-hero-goal">
            {goal && <span className="hm2-hero-eyebrow">{t("Objetivo")}</span>}
            <p className="hm2-hero-title">{goal ? t(goal) : t("Tu plan de bienestar")}</p>
            <p className="hm2-hero-source">{motorPlan ? t("Plan del Motor 365") : t("Plan personalizado con IA")}</p>
          </div>
          {steps ? (
            <div className="hm2-hero-ring-col">
              <ProgressRing className="hm2-hero-ring" value={ratio(steps)} size={72} stroke={5}
                label={t("Actividades completadas")} valueText={stepsText}>
                <IonIcon icon={trophyOutline} />
                <strong className="hm2-plan-step-count" data-wide={stepsCount.length > 3 || undefined}>{stepsCount}</strong>
              </ProgressRing>
              <span className="hm2-hero-ring-caption" aria-hidden="true">{t("Actividades completadas")}</span>
            </div>
          ) : (
            // Pasos sin confirmar: anillo vacío con "—", nunca un 0/5 inventado.
            <div className="hm2-hero-ring-col" aria-hidden="true">
              <div className="hm2-hero-ring hm2-hero-ring-unknown">
                <IonIcon icon={trophyOutline} />
                <strong className="hm2-plan-step-count">{stepsCount}</strong>
              </div>
              <span className="hm2-hero-ring-caption">{t("Actividades completadas")}</span>
            </div>
          )}
        </div>

        <HomeProtocolSteps today={today} onOpenStep={onOpenStep} />

        {stepsUnavailable && <p className="hm2-note" role="status">{t("No pudimos cargar tus pasos de hoy.")}</p>}
        {today.paused && <p className="hm2-note" role="status">{t("Plan en pausa")}</p>}

        <IonButton shape="round" className="hm2-hero-cta" onClick={onOpen}
          aria-label={`${t("Continuar mi plan")}: ${stepsText}. ${t("Abrir protocolo de hoy")}`}>
          {t("Continuar mi plan")}
          <IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
        </IonButton>
      </GlassCard>
      {hasMetrics && <HomeDayMetrics water={today.water} kcal={today.kcal}
        waterText={water} kcalText={kcal} onOpen={onOpenMetrics} />}
      <div className="hm2-hero-progress">
        <WellnessProgress day={day} totalDays={totalDays} />
      </div>
    </>
  );
}
