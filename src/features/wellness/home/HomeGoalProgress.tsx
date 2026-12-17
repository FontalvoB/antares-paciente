import type { CSSProperties } from "react";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { arrowDown, arrowUp, barbellOutline, bodyOutline, chevronForward, flag, scaleOutline, trendingDownOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { useHomeBodyWeight } from "./useHomeBodyWeight";
import { formatWeightTarget, weightGoalProgress } from "./weight-goal";

const GOAL_ICON: Record<string, string> = {
  "Bajar de peso": trendingDownOutline,
  "Subir masa muscular": barbellOutline,
  "Definición muscular": bodyOutline,
};

type Props = {
  goal: string | null;
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "start" | "latest" | "target" | "status" | "loadFailed">;
  onOpen: () => void;
};

/**
 * Objetivo y recorrido de peso bajo el saludo, en una tarjeta de la familia de
 * Inicio junto a la onda de Vita: objetivo y meta, peso actual con su cambio y una barra fina de
 * avance. Solo datos reales; sin registros invita a pesarse.
 */
export function HomeGoalProgress({ goal, weight, onOpen }: Props) {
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
  const header = (
    <span className="hm2-goal-top">
      <span className="hm2-goal-badge"><IonIcon icon={GOAL_ICON[goal ?? ""] ?? scaleOutline} /></span>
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
  const initialOnly = latest.source === "plan";
  const current = t("{value} kg", { value: number.format(latest.kg) });
  const toward = Boolean(progress && !progress.inside && progress.closer > 0);
  const share = progress ? Math.min(1, Math.max(0, progress.share)) : 0;

  return (
    <IonButton fill="clear" className="hm2-goal" onClick={onOpen}
      aria-label={[goal ? t("Objetivo · {goal}", { goal: title }) : title, targetText, initialOnly && t("Peso inicial"), current, changeText && (change === 0 ? changeText : change! < 0 ? `−${changeText}` : `+${changeText}`), progressLabel]
        .filter(Boolean).join(". ")}>
      <span className="hm2-goal-copy" aria-hidden="true">
        {header}
        <span className="hm2-goal-now">
          <strong className="hm2-goal-value">{number.format(latest.kg)}<small>kg</small></strong>
          {initialOnly ? <span className="hm2-goal-change">{t("Peso inicial")}</span>
            : change !== null && (
              <span className="hm2-goal-change" data-toward={toward || undefined}>
                {change !== 0 && <IonIcon icon={change < 0 ? arrowDown : arrowUp} />}
                {change === 0 ? t("Sin cambio") : t("{value} kg", { value: number.format(Math.abs(change)) })}
              </span>
            )}
        </span>
        {progress && start && target ? (
          // Recorrido: inicio a la izquierda, meta a la derecha y el peso de hoy como punto.
          <span className="hm2-goal-rail" data-share={share} data-inside={progress.inside || undefined}
            style={{ "--goal-at": `${share * 100}%` } as CSSProperties}>
            <span className="hm2-goal-track"><i className="hm2-goal-fill" /><i className="hm2-goal-dot" /></span>
            <span className="hm2-goal-ends">
              <span>{number.format(start.kg)}</span>
              <span className="hm2-goal-end-target">
                <IonIcon icon={flag} />
                {formatWeightTarget(target, number.format, t)}
              </span>
            </span>
          </span>
        ) : targetText ? <span className="hm2-goal-target">{targetText}</span>
          : changeText && <span className="hm2-goal-target">{changeText}</span>}
      </span>
    </IonButton>
  );
}
