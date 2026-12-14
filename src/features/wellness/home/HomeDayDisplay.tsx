import { IonButton } from "@ionic/react";
import { useState } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import type { Progress } from "./home-today";

interface DayDisplayProps {
  localDate: string;
  steps?: Progress | null;
}

/** El visor comparte los pasos confirmados del plan. Sin datos solo muestra la fecha. */
export function HomeDayDisplay({ localDate, steps }: DayDisplayProps) {
  const { t, lang } = useI18n();
  const [showSteps, setShowSteps] = useState(false);
  const date = new Date(`${localDate}T00:00:00Z`);
  const weekday = date.toLocaleDateString(lang, { weekday: "long", timeZone: "UTC" });
  const day = date.toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" });
  const progress = showSteps && steps;
  const display = (
    <span className="hm2-day-display" data-view={progress ? "progress" : "date"}>
      <span className="hm2-day-matrix" aria-hidden="true">
        {progress ? Array.from({ length: progress.goal }, (_, index) => (
          <span key={index} className="hm2-day-bar" data-lit={index < progress.value} />
        )) : <span className="hm2-day-optics" />}
      </span>
      {progress ? (
        <span className="hm2-day-reading" key="progress">
          <span>{t("Tu día")}</span>
          <strong>{progress.value}/{progress.goal}</strong>
        </span>
      ) : (
        <time className="hm2-day-reading" dateTime={localDate} key="date">
          <span>{weekday}</span>
          <strong>{day}</strong>
        </time>
      )}
    </span>
  );

  if (!steps) return display;
  return (
    <IonButton className="hm2-day-toggle" fill="clear" onClick={() => setShowSteps(!showSteps)}>
      {display}
      <span className="wl-sr-only">
        {progress ? t("Actividades completadas. Mostrar fecha") : t("Mostrar actividades completadas")}
      </span>
    </IonButton>
  );
}
