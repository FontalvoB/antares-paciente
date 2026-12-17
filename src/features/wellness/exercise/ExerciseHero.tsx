import type { ReactNode } from "react";
import { ModuleMark } from "../../../components/shell/ModuleHeading";
import { IonButton, IonIcon } from "@ionic/react";
import { checkmark, informationCircleOutline, leafOutline, play, playForward } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { SessionTrack } from "./SessionTrack";
import { sessionArt, type SessionKind } from "./exercise-media";

export type HeroState = "pending" | "resume" | "done" | "rest";

/**
 * Lo que toca hoy: ilustración del tipo de sesión, nombre, duración, la barra
 * de la sesión y una sola acción según el estado. Va directo sobre el lienzo.
 * Es el único `h1` de la pantalla; la fase y la semana están en «Tu camino».
 */
export function ExerciseHero(props: {
  state: HeroState;
  kind: SessionKind;
  name: string;
  minutes: number;
  count: number;
  /** Duración de cada ejercicio en el orden de la sesión. */
  weights: number[];
  completed?: boolean[];
  /** Avance del ejercicio en el que quedó la sesión a medias (0–1). */
  progress?: number;
  deload: boolean;
  /** Posición de la sesión a medias («ejercicio 2 de 4»). */
  resumeIndex?: number;
  /** Por qué hoy no hay sesión (mareo, dolor). */
  restNote?: string;
  /** Por qué la sesión de hoy es más suave (fatiga, molestia, sueño). */
  adjustNote?: string;
  onStart: () => void;
  /** Debajo del CTA: chip opcional «¿Algo te molesta hoy?». */
  children?: ReactNode;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const { state } = props;
  const eyebrow =
    state === "done" ? t("Sesión hecha")
      : state === "rest" ? t("Sesión de hoy")
        : state === "resume" ? t("Sesión a medias")
          : t("Sesión de hoy");
  const summary = props.count === 1
    ? t("{minutes} min · 1 ejercicio", { minutes: number.format(props.minutes) })
    : t("{minutes} min · {count} ejercicios", {
        minutes: number.format(props.minutes),
        count: number.format(props.count),
      });
  return (
    <section className={`ex-hero is-${state}`} aria-labelledby="ex-hero-title">
      <div className="ex-hero-top">
        <div className="ex-hero-copy">
          {/* La marca del módulo va con «Sesión de hoy»: el h1 es el nombre de la
              sesión y ya lo acompaña la pesa 3D. */}
          <p className="ex-eyebrow">
            <ModuleMark module="exercise" />
            {state === "done" && <IonIcon icon={checkmark} aria-hidden="true" />}
            {eyebrow}
          </p>
          <h1 id="ex-hero-title" className="ex-hero-title">
            {state === "rest" ? t("Hoy descansas") : props.name}
          </h1>
          {state !== "rest" && <p className="ex-hero-summary">{summary}</p>}
        </div>
        <img
          className="ex-hero-art"
          src={sessionArt(state === "rest" ? "mobility" : props.kind)}
          alt=""
          aria-hidden="true"
        />
      </div>
      {(state === "pending" || state === "resume") && (
        <SessionTrack
          weights={props.weights}
          completed={state === "resume" ? props.completed : undefined}
          index={state === "resume" ? props.resumeIndex : undefined}
          progress={props.progress}
        />
      )}
      {props.deload && state !== "rest" && (
        <p className="ex-badge">
          <IonIcon icon={leafOutline} aria-hidden="true" />
          {t("Semana de descarga")}
        </p>
      )}
      {state !== "rest" && state !== "done" && props.adjustNote && (
        <p className="ex-hero-adjust" role="status">
          <IonIcon icon={informationCircleOutline} aria-hidden="true" />
          <span>{props.adjustNote}</span>
        </p>
      )}
      {state === "rest" && props.restNote && (
        <p className="ex-hero-note" role="status">{props.restNote}</p>
      )}
      {(state === "pending" || state === "resume") && (
        <IonButton expand="block" className="ex-primary" onClick={() => { haptics.light(); props.onStart(); }}>
          <IonIcon slot="start" icon={state === "resume" ? playForward : play} aria-hidden="true" />
          {state === "resume" && props.resumeIndex !== undefined
            ? t("Retomar · ejercicio {n} de {total}", {
                n: number.format(props.resumeIndex + 1),
                total: number.format(props.count),
              })
            : t("Empezar sesión guiada")}
        </IonButton>
      )}
      {props.children}
    </section>
  );
}
