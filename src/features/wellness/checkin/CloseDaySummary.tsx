import { IonIcon } from "@ionic/react";
import { checkboxOutline, flameOutline } from "ionicons/icons";
import { waterGlass } from "../../../components/icons/water-glass";
import { useI18n } from "../../../i18n/I18nContext";
import type { CloseDaySummaryData } from "./close-day-summary";

/** Texto de racha sin promesas: solo el valor vigente de la fuente real. */
function useStreakText() {
  const { t } = useI18n();
  return (streak: number | null) =>
    streak === null
      ? null
      : streak === 1
        ? t("Racha actual: 1 día")
        : t("Racha actual: {count} días", { count: String(streak) });
}

function StreakLine({ streak }: { streak: number | null }) {
  const text = useStreakText()(streak);
  if (!text) return null;
  return (
    <p className="wc-streak">
      <IonIcon icon={flameOutline} aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}

/**
 * AWA-199: resumen posterior al cierre con progreso real del protocolo, agua,
 * calorías registradas y racha. Sin pasos físicos ni ánimo (no hay fuente).
 */
export function CloseDaySummary({ data }: { data: CloseDaySummaryData }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", {
    maximumFractionDigits: 0,
  });
  return (
    <section className="wc-summary" aria-labelledby="wc-summary-title">
      <h2 id="wc-summary-title">{t("Tu día en resumen")}</h2>
      <dl>
        <div>
          <dt><IonIcon icon={checkboxOutline} aria-hidden="true" />{t("Protocolo")}</dt>
          <dd>
            {t("{done} de {total} pasos", {
              done: String(data.protocolDone),
              total: String(data.protocolTotal),
            })}
          </dd>
        </div>
        <div>
          <dt><IonIcon icon={waterGlass} aria-hidden="true" />{t("Agua")}</dt>
          <dd>{t("{value} ml", { value: number.format(data.waterMl) })}</dd>
        </div>
        <div>
          <dt><IonIcon icon={flameOutline} aria-hidden="true" />{t("Calorías registradas")}</dt>
          <dd>{t("{value} kcal", { value: number.format(data.kcal) })}</dd>
        </div>
      </dl>
      <StreakLine streak={data.streak} />
    </section>
  );
}
