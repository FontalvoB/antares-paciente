import { useState } from "react";
import { IonButton, IonIcon, IonModal, IonRange, IonToggle } from "@ionic/react";
import { chatbubbleEllipsesOutline, createOutline, optionsOutline, pauseCircleOutline, informationCircleOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { ExerciseCheckin } from "./exercise-plan";
import { hasExerciseConcern } from "./exercise-checkin";

type Translate = (key: string, params?: Record<string, string>) => string;

function painWord(pain: number, t: Translate): string {
  if (pain === 0) return t("sin dolor");
  if (pain <= 3) return t("leve");
  if (pain <= 6) return t("moderado");
  return t("fuerte");
}

/** Resumen corto de lo que contó la persona: «Dolor 5 · poca energía». */
function summary(check: ExerciseCheckin, t: Translate): string {
  return [
    check.pain > 0 ? t("Dolor {pain} de 10", { pain: String(check.pain) }) : "",
    check.fatigue ? t("poca energía") : "",
    check.dizziness ? t("mareo") : "",
  ].filter(Boolean).join(" · ");
}

/**
 * «¿Algo te molesta hoy?»: chip opcional (nunca primero) que abre una hoja
 * con dolor 0–10, poca energía y mareo. La sesión se ajusta al momento y la
 * hoja explica el ajuste sin lenguaje médico; dolor ≥ 7 o mareo la pausan.
 */
export function ExerciseCheck(props: {
  check: ExerciseCheckin;
  /** Qué cambia hoy con estas respuestas (ya traducido). */
  effect: string;
  resting: boolean;
  onChange: (patch: Partial<ExerciseCheckin>) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { check } = props;
  const answered = hasExerciseConcern(check);
  const painText = t("{pain} de 10 · {word}", { pain: String(check.pain), word: painWord(check.pain, t) });

  return (
    <>
      <button
        type="button"
        className={`ex-check-chip${answered ? " is-answered" : ""}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <IonIcon icon={answered ? createOutline : chatbubbleEllipsesOutline} aria-hidden="true" />
        <span>
          {answered ? (
            <>
              <strong>{summary(check, t)}</strong> · {t("Cambiar")}
            </>
          ) : t("¿Algo te molesta hoy?")}
        </span>
      </button>
      <IonModal
        className="ex-check-sheet"
        isOpen={open}
        onDidDismiss={() => setOpen(false)}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        aria-labelledby="ex-check-title"
      >
        <div className="ex-check">
          <h2 id="ex-check-title">{t("¿Algo te molesta hoy?")}</h2>
          <p className="ex-check-intro">
            {t("Es opcional. Ajustamos tu sesión de hoy y lo sumamos a tu cierre del día.")}
          </p>

          <div className="ex-check-field">
            <div className="ex-check-label">
              <span id="ex-check-pain">{t("Dolor o molestia")}</span>
              <strong aria-hidden="true">{painText}</strong>
            </div>
            <IonRange
              aria-labelledby="ex-check-pain"
              aria-valuetext={painText}
              min={0}
              max={10}
              step={1}
              snaps
              ticks
              value={check.pain}
              onIonInput={(event) => {
                const value = event.detail.value;
                props.onChange({ pain: typeof value === "number" ? value : value.lower });
              }}
            >
              <span slot="start" className="ex-check-end" aria-hidden="true">0</span>
              <span slot="end" className="ex-check-end" aria-hidden="true">10</span>
            </IonRange>
          </div>

          <IonToggle
            className="ex-check-toggle"
            checked={check.fatigue}
            onIonChange={(event) => props.onChange({ fatigue: event.detail.checked })}
          >
            {t("Tengo poca energía")}
          </IonToggle>
          <IonToggle
            className="ex-check-toggle"
            checked={check.dizziness}
            onIonChange={(event) => props.onChange({ dizziness: event.detail.checked })}
          >
            {t("Siento mareo")}
          </IonToggle>

          <p className={props.resting ? "ex-check-effect is-rest" : "ex-check-effect"} role="status">
            <IonIcon
              icon={props.resting ? pauseCircleOutline : answered ? optionsOutline : informationCircleOutline}
              aria-hidden="true"
            />
            <span key={props.effect}>{props.effect}</span>
          </p>

          <IonButton expand="block" className="ex-primary" onClick={() => setOpen(false)}>
            {t("Listo")}
          </IonButton>
        </div>
      </IonModal>
    </>
  );
}
