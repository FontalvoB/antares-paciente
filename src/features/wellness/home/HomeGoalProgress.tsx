import { IonButton, IonIcon, IonProgressBar, IonSkeletonText } from "@ionic/react";
import { chevronForward, scaleOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { useHomeBodyWeight } from "./useHomeBodyWeight";
import { formatWeightTarget, weightGoalProgress } from "./weight-goal";

type Props = {
  goal: string | null;
  weight: Pick<ReturnType<typeof useHomeBodyWeight>, "start" | "latest" | "target" | "status" | "loadFailed">;
  onOpen: () => void;
};

export function HomeGoalProgress({ goal, weight, onOpen }: Props) {
  const { t, lang } = useI18n();
  const { start, latest, target, status, loadFailed } = weight;
  if (status === "loading" && !latest) {
    return <div className="hm2-goal hm2-goal-loading" role="status" aria-label={t("Cargando…")}><IonSkeletonText /></div>;
  }

  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  const hasChange = start && latest && start.date !== latest.date;
  const journey = latest && (hasChange
    ? t("{start} → {current} kg", { start: number.format(start.kg), current: number.format(latest.kg) })
    : t("{value} kg", { value: number.format(latest.kg) }));
  const progress = start && latest && target ? weightGoalProgress(start, latest, target) : null;
  const detail = target && latest
    ? t("meta {range}", { range: formatWeightTarget(target, number.format, t) })
    : hasChange
      ? t("{value} kg", {
        value: new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" })
          .format(latest.kg - start.kg).replace("-", "−"),
      })
      : null;
  const title = goal ? t(goal) : t("Peso e IMC");
  const empty = t(loadFailed ? "Peso e IMC" : "Registra tu peso");
  const progressLabel = progress && (progress.inside
    ? t("Estás dentro de tu rango objetivo.")
    : t("{progress} de avance hacia tu meta de peso", { progress: percent.format(progress.share) }));

  return (
    <IonButton fill="clear" className="hm2-goal" onClick={onOpen}
      aria-label={latest ? [title, journey, detail, progressLabel].filter(Boolean).join(". ") : empty}>
      <IonIcon slot="start" icon={scaleOutline} aria-hidden="true" />
      <span className="hm2-goal-copy">
        <strong>{latest ? title : empty}</strong>
        {latest && (
          <span className="hm2-goal-line">
            <span>{journey}</span>
            {detail && <span>· {detail}</span>}
          </span>
        )}
        {progress && <IonProgressBar value={progress.share} aria-hidden="true" />}
      </span>
      <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
    </IonButton>
  );
}
