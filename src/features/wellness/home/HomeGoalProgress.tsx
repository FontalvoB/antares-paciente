import { IonButton, IonIcon, IonProgressBar, IonSkeletonText } from "@ionic/react";
import { arrowDown, arrowUp, chevronForward } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { Progress } from "./home-today";
import type { useHomeBodyWeight } from "./useHomeBodyWeight";
import { formatWeightTarget, weightGoalProgress } from "./weight-goal";

type Props = {
  goal: string | null;
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "start" | "latest" | "target" | "status" | "loadFailed">;
  onOpen: () => void;
  steps?: Progress | null;
  onOpenPlan?: () => void;
};

/**
 * Objetivo y recorrido de peso bajo el saludo, como texto de la cabecera (sin
 * tarjeta): objetivo y meta, peso actual con su cambio y una barra fina de
 * avance. Solo datos reales; sin registros invita a pesarse.
 */
export function HomeGoalProgress({ steps, onOpenPlan, ...props }: Props) {
  const { t } = useI18n();
  const daily = !props.goal && !props.weight.target && steps && steps.goal > 0 && onOpenPlan && props.weight.status === "ready";
  return (
    <>
      {daily && (
        <IonButton className="hm2-goal hm2-goal-daily" fill="clear" onClick={onOpenPlan}>
          <span className="hm2-goal-copy">
            <span className="hm2-goal-top">
              <span className="hm2-goal-label">{t("Objetivo de hoy")}</span>
              <span className="hm2-goal-target" aria-hidden="true">{steps.value}/{steps.goal}</span>
              <span className="wl-sr-only">{t("{done} de {total} actividades", {
                done: String(steps.value), total: String(steps.goal),
              })}</span>
            </span>
            <IonProgressBar aria-hidden="true" value={steps.value / steps.goal} />
          </span>
          <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
        </IonButton>
      )}
      <WeightProgress {...props} showTitle={!daily} />
    </>
  );
}

function WeightProgress({ goal, weight, onOpen, showTitle }: Props & { showTitle: boolean }) {
  const { t, lang } = useI18n();
  const { start, latest, target, status, loadFailed } = weight;
  if (status === "loading" && !latest) {
    return (
      <div className="hm2-goal hm2-goal-loading" role="status" aria-label={t("Cargando…")}>
        <IonSkeletonText animated className="hm2-goal-skeleton-label" />
        <IonSkeletonText animated className="hm2-goal-skeleton-value" />
      </div>
    );
  }

  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  const title = goal ? t(goal) : target ? t("Objetivo de peso") : t("Peso e IMC");
  const targetText = target ? t("Meta {range}", { range: formatWeightTarget(target, number.format, t) }) : null;
  const header = showTitle && (
    <span className="hm2-goal-top">
      <span className="hm2-goal-label">{title}</span>
      <IonIcon icon={chevronForward} aria-hidden="true" />
    </span>
  );

  if (!latest) {
    const empty = t(loadFailed ? "Peso e IMC" : "Registra tu peso");
    return (
      <IonButton fill="clear" className="hm2-goal" data-empty onClick={onOpen}>
        <span className="hm2-goal-copy">
          {(goal || target) && header}
          {targetText && <span className="hm2-goal-target">{targetText}</span>}
          <span className="hm2-goal-cta">{empty}</span>
        </span>
        {!(goal || target) && <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />}
      </IonButton>
    );
  }

  const change = start && start.date !== latest.date ? Math.round((latest.kg - start.kg) * 10) / 10 : null;
  const progress = start && target ? weightGoalProgress(start, latest, target) : null;
  const changeText = change !== null && start
    ? change === 0
      ? t("Sin cambio desde {start} kg", { start: number.format(start.kg) })
      : t("{change} kg desde {start} kg", { change: number.format(Math.abs(change)), start: number.format(start.kg) })
    : null;
  const progressLabel = progress && (progress.inside
    ? t("Estás dentro de tu rango objetivo.")
    : t("{progress} de avance hacia tu meta de peso", { progress: percent.format(progress.share) }));
  const current = t("{value} kg", { value: number.format(latest.kg) });

  return (
    <IonButton fill="clear" className="hm2-goal" onClick={onOpen}
      aria-label={[goal ? t("Objetivo · {goal}", { goal: title }) : title, targetText, current, changeText && (change! < 0 ? `−${changeText}` : `+${changeText}`), progressLabel]
        .filter(Boolean).join(". ")}>
      <span className="hm2-goal-copy" aria-hidden="true">
        {header}
        <span className="hm2-goal-now">
          <strong className="hm2-goal-value">{number.format(latest.kg)}<small>kg</small></strong>
          {targetText && <span className="hm2-goal-target">{targetText}</span>}
          {!showTitle && <IonIcon icon={chevronForward} aria-hidden="true" />}
        </span>
        {changeText && (
          <span className="hm2-goal-change" data-toward={progress && !progress.inside && progress.closer > 0 ? "" : undefined}>
            {change !== 0 && <IonIcon icon={change! < 0 ? arrowDown : arrowUp} />}
            {changeText}
          </span>
        )}
        {progress && <IonProgressBar value={progress.share} />}
      </span>
    </IonButton>
  );
}
