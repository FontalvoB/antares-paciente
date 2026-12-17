import { useId, useState } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import {
  arrowForward,
  checkmark,
  checkmarkCircleOutline,
  chevronDown,
  cloudOfflineOutline,
  cloudUploadOutline,
  phonePortraitOutline,
  close,
  pause,
  play,
  playSkipForwardOutline,
  refreshOutline,
} from "ionicons/icons";
import { haptics } from "../../../services/haptics";
import { useI18n } from "../../../i18n/I18nContext";
import type { PlannedExercise } from "./exercise-plan";
import { doseText, restText } from "./exercise-dose";
import { RingProgress } from "../../../components/RingProgress";
import { seconds } from "../../../design/motion";
import { ExerciseDemo, ExerciseDisclosure, TechniqueSummary } from "./ExerciseList";
import { sessionArt, type SessionKind } from "./exercise-media";
import { SessionTrack } from "./SessionTrack";

const ringTransition = { duration: seconds("base") };

function clock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/**
 * Sesión guiada a pantalla completa: el ejercicio actual grande con su demo,
 * cronómetro, «Siguiente: …», pausar y saltar. El SOS sigue en la barra
 * común. Al llegar a cero no avanza solo (la pantalla pudo estar bloqueada):
 * la acción principal pasa a «Siguiente ejercicio».
 */
export function GuidedSession(props: {
  exercises: PlannedExercise[];
  index: number;
  remaining: number;
  duration: number;
  paused: boolean;
  completed?: boolean[];
  /** Duración de cada ejercicio, en el orden de la sesión. */
  weights: number[];
  fallback: SessionKind;
  onTogglePause: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const [techOpen, setTechOpen] = useState(false);
  const techId = useId();
  const { exercises, index } = props;
  const current = exercises[index];
  const next = exercises[index + 1];
  const last = index + 1 >= exercises.length;
  const ended = props.remaining <= 0;
  const dose = [doseText(current, t, number), restText(current, t, number)].filter(Boolean).join(" · ");
  const status = ended ? t("¡Listo!") : props.paused ? t("En pausa") : t("Tiempo restante");

  return (
    <div className="ex-session">
      <div className="ex-session-bar">
        <IonButton fill="clear" className="ex-session-exit" onClick={props.onExit} aria-label={t("Salir de la sesión")}>
          <IonIcon icon={close} slot="icon-only" aria-hidden="true" />
        </IonButton>
        <div className="ex-session-progress">
          <p className="ex-session-count">
            {t("Ejercicio {n} de {total}", { n: number.format(index + 1), total: number.format(exercises.length) })}
          </p>
          <SessionTrack
            weights={props.weights}
            completed={props.completed}
            index={index}
            progress={1 - props.remaining / Math.max(1, props.duration)}
          />
        </div>
      </div>

      <div className="ex-session-stage">
        <RingProgress
          size={240}
          stroke={8}
          value={ended ? 1 : props.remaining / Math.max(1, props.duration)}
          trackColor="var(--ui-primary-soft)"
          color={ended ? "var(--ui-success)" : props.paused ? "var(--ui-text-secondary)" : "var(--ui-primary)"}
          transition={ringTransition}
        >
          <ExerciseDemo id={current.id} fallback={props.fallback} className="ex-session-demo" />
        </RingProgress>
        <h1 className="ex-session-name">{current.name[lang]}</h1>
        {dose && <p className="ex-session-dose">{dose}</p>}
      </div>

      <div className={`ex-countdown${props.paused ? " is-paused" : ""}${ended ? " is-ended" : ""}`}>
        <strong role="timer" aria-label={t("Tiempo restante")}><b key={props.remaining}>{clock(props.remaining)}</b></strong>
        <span aria-live="polite">{status}</span>
      </div>

      <div className="ex-session-actions">
        {ended ? (
          <IonButton expand="block" className="ex-primary" onClick={() => { haptics.light(); props.onNext(); }}>
            {last ? t("Terminar sesión") : t("Siguiente ejercicio")}
            <IonIcon slot="end" icon={last ? checkmark : arrowForward} aria-hidden="true" />
          </IonButton>
        ) : (
          <>
            <IonButton expand="block" className="ex-primary" onClick={() => { haptics.light(); props.onTogglePause(); }}>
              <IonIcon slot="start" icon={props.paused ? play : pause} aria-hidden="true" />
              {props.paused ? t("Continuar") : t("Pausar")}
            </IonButton>
            <IonButton expand="block" fill="outline" className="ex-secondary" onClick={() => { haptics.light(); props.onNext(); }}>
              <IonIcon slot="start" icon={playSkipForwardOutline} aria-hidden="true" />
              {last ? t("Terminar sesión") : t("Saltar")}
            </IonButton>
          </>
        )}
      </div>

      <p className="ex-session-next">
        {next ? (
          <>
            <span>{t("Siguiente")}:</span> {next.name[lang]}
            {doseText(next, t, number) && ` · ${doseText(next, t, number)}`}
          </>
        ) : t("Último ejercicio de hoy")}
      </p>

      <div className="ex-session-tech">
        <button
          type="button"
          className="ex-tech-toggle"
          aria-expanded={techOpen}
          aria-controls={techId}
          onClick={() => setTechOpen((value) => !value)}
        >
          {t("Cómo se hace")}
          <IonIcon icon={chevronDown} className={techOpen ? "is-open" : undefined} aria-hidden="true" />
        </button>
        <ExerciseDisclosure id={techId} open={techOpen}>
          <TechniqueSummary exercise={current} />
        </ExerciseDisclosure>
      </div>
    </div>
  );
}

export type SaveState = "saving" | "saved" | "failed" | "local";

/** Celebración breve al terminar: lo logrado y el estado del paso del protocolo. */
export function SessionDone(props: {
  kind: SessionKind;
  seconds: number;
  total: number;
  onRestart: () => void;
  count: number;
  save: SaveState;
  points?: number;
  onRetry: () => void;
  onProtocol: () => void;
  onHome: () => void;
  children?: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const empty = props.count === 0;
  const saveText = {
    saving: t("Guardando el paso Ejercicio…"),
    saved: props.points
      ? t("Paso Ejercicio completado · +{points} puntos", { points: number.format(props.points) })
      : t("Paso Ejercicio completado"),
    failed: t("No pudimos guardar el paso. Tu sesión quedó en el teléfono."),
    local: t("Guardado"),
  }[props.save];
  const saveIcon = {
    saving: cloudUploadOutline,
    saved: checkmarkCircleOutline,
    failed: cloudOfflineOutline,
    local: phonePortraitOutline,
  }[props.save];
  return (
    <section className={empty ? "ex-done is-empty" : "ex-done"} aria-labelledby="ex-done-title">
      <span className="ex-done-mark" aria-hidden="true">
        <img src={sessionArt(props.kind)} alt="" />
        <span className="ex-done-badge"><IonIcon icon={empty ? refreshOutline : checkmark} /></span>
      </span>
      <h1 id="ex-done-title" className="ex-done-title">
        {empty ? t("Pendiente") : props.count === props.total ? t("¡Sesión hecha!") : t("Tu progreso de hoy")}
      </h1>
      <dl className="ex-done-summary">
        <div>
          <dt>{t("Ejercicios")}</dt>
          <dd>{t("{done} de {total}", { done: number.format(props.count), total: number.format(props.total) })}</dd>
        </div>
        <div>
          <dt>{t("Tiempo activo")}</dt>
          <dd>{clock(props.seconds)}</dd>
        </div>
      </dl>
      {!empty && (
        <p className={`ex-done-save is-${props.save}`} role="status">
          <IonIcon icon={saveIcon} aria-hidden="true" />
          <span>{saveText}</span>
        </p>
      )}
      {!empty && props.save === "failed" && (
        <IonButton fill="clear" className="ex-link" onClick={props.onRetry}>
          <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
          {t("Reintentar")}
        </IonButton>
      )}
      {props.children}
      {empty && (
        <IonButton expand="block" className="ex-primary" onClick={props.onRestart}>
          {t("Intentar de nuevo")}
        </IonButton>
      )}
      <IonButton expand="block" fill={empty ? "clear" : "solid"} className={empty ? "ex-link" : "ex-primary"} onClick={props.onProtocol}>
        {t("Volver al protocolo")}
      </IonButton>
      <IonButton fill="clear" className="ex-link" onClick={props.onHome}>
        {t("Ir al inicio")}
      </IonButton>
    </section>
  );
}
