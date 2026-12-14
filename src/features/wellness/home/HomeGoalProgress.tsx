import { IonButton, IonIcon, IonProgressBar, IonSkeletonText } from "@ionic/react";
import { flagOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { toLocalISODate } from "../../../utils/dates";
import type { WellnessPlanSnapshot } from "../state/wellness-home-store";
import type { WeightPoint } from "./useHomeBodyWeight";

type Props = {
  goal: string | null;
  plan: Pick<WellnessPlanSnapshot, "createdAt" | "startDate" | "weightKg" | "targetWeightKg" | "totalDays">;
  day: number | null;
  weight: WeightPoint | null;
  loading: boolean;
  onDefine: () => void;
};

function goalProgress({ goal, plan, day, weight }: Props) {
  if (!goal) return null;
  const { weightKg: baseline, targetWeightKg: target } = plan;
  if (target != null) {
    const goalDate = plan.createdAt ? toLocalISODate(new Date(plan.createdAt)) : plan.startDate;
    if (!baseline || !weight || weight.date < plan.startDate || weight.date < goalDate || target === baseline) return null;
    const total = Math.abs(target - baseline);
    const done = Math.max(0, (weight.kg - baseline) * Math.sign(target - baseline));
    return { done, total, unit: "kg" } as const;
  }
  return day !== null && day > 0 && plan.totalDays >= day
    ? { done: day, total: plan.totalDays, unit: "days" } as const
    : null;
}

export function HomeGoalProgress(props: Props) {
  const { t, lang } = useI18n();
  const progress = goalProgress(props);
  if (props.loading && !progress) {
    return <div className="hm2-goal" role="status" aria-label={t("Cargando…")}><IonSkeletonText /></div>;
  }
  if (!progress || !props.goal) {
    return (
      <IonButton fill="clear" className="hm2-goal-define" onClick={props.onDefine}>
        <IonIcon slot="start" icon={flagOutline} aria-hidden="true" />
        {t("Definir mi objetivo")}
      </IonButton>
    );
  }

  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 1 });
  const done = number.format(progress.done);
  const total = number.format(progress.total);
  const label = progress.unit === "kg"
    ? t("{done} de {total} kg", { done, total })
    : t("Día {day} de {total}", { day: done, total });
  return (
    <div className="hm2-goal">
      <p className="hm2-goal-copy">
        <strong><IonIcon icon={flagOutline} aria-hidden="true" />{t(props.goal)}</strong>
        <span>{label}</span>
      </p>
      <IonProgressBar value={Math.min(1, progress.done / progress.total)} aria-hidden="true" />
    </div>
  );
}
