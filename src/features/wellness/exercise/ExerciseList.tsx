import { useId, useState } from "react";
import { IonIcon } from "@ionic/react";
import { chevronDown, timeOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import type { PlannedExercise } from "./exercise-plan";
import { doseText, restText } from "./exercise-dose";
import { exerciseDemo, exerciseKind, sessionArt, type SessionKind } from "./exercise-media";

/**
 * Demo del movimiento: alterna el cuadro inicial y el final con un fundido
 * en bucle. Con Reduce Motion solo se ve el cuadro inicial (CSS). Sin par de
 * demos, el arte del tipo de sesión.
 */
export function ExerciseDemo({ id, fallback, className }: { id: string; fallback?: SessionKind; className?: string }) {
  const demo = exerciseDemo(id);
  const [failed, setFailed] = useState<string>();
  if (!demo || failed === id) {
    return (
      <span className={`ex-demo is-fallback ${className ?? ""}`.trim()} aria-hidden="true">
        <img src={sessionArt(fallback ?? exerciseKind(id))} alt="" />
      </span>
    );
  }
  return (
    <span className={`ex-demo ${className ?? ""}`.trim()} aria-hidden="true">
      <img className="ex-demo-a" src={demo.a} alt="" onError={() => setFailed(id)} />
      <img className="ex-demo-b" src={demo.b} alt="" onError={() => setFailed(id)} />
    </span>
  );
}

/** Técnica en 2–3 líneas: los primeros pasos y la respiración. */
export function TechniqueSummary({ exercise }: { exercise: PlannedExercise }) {
  const { t, lang } = useI18n();
  const { guide, dose } = exercise;
  return (
    <div className="ex-tech">
      <ol>
        {guide.steps.slice(0, 3).map((step, index) => <li key={index}>{step[lang]}</li>)}
      </ol>
      <p><strong>{t("Respiración")}:</strong> {guide.breathing[lang]}</p>
      {dose.rir && (
        <p>{t("Deja {rir} repeticiones en reserva: termina cada serie sin llegar al límite.", { rir: dose.rir })}</p>
      )}
      <p><strong>{t("Más fácil")}:</strong> {guide.easier[lang]}</p>
    </div>
  );
}

function ExerciseCard({ exercise, fallback }: { exercise: PlannedExercise; fallback: SessionKind }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const [open, setOpen] = useState(false);
  const techId = useId();
  const dose = doseText(exercise, t, number);
  const rest = restText(exercise, t, number);
  return (
    <li className="ex-item">
      <div className="ex-item-main">
        <ExerciseDemo id={exercise.id} fallback={fallback} className="ex-item-demo" />
        <div className="ex-item-copy">
          <h3 className="ex-item-name">{exercise.name[lang]}</h3>
          <p className="ex-item-dose">
            {dose && <span className="ex-item-amount">{dose}</span>}
            {rest && (
              <span className="ex-item-rest">
                <IonIcon icon={timeOutline} aria-hidden="true" />
                {rest}
              </span>
            )}
          </p>
          <button
            type="button"
            className="ex-tech-toggle"
            aria-expanded={open}
            aria-controls={techId}
            onClick={() => setOpen((value) => !value)}
          >
            {t("Cómo se hace")}
            <IonIcon icon={chevronDown} className={open ? "is-open" : undefined} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div id={techId} hidden={!open}>
        {open && <TechniqueSummary exercise={exercise} />}
      </div>
    </li>
  );
}

/** Los 4 ejercicios del día con su demo, dosis, descanso y técnica desplegable. */
export function ExerciseList({ exercises, minutes, fallback }: {
  exercises: PlannedExercise[];
  minutes: number;
  fallback: SessionKind;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  return (
    <section className="ex-exercises" aria-labelledby="ex-list-title">
      <div className="ex-section-head">
        <h2 id="ex-list-title">
          {exercises.length === 1 ? t("Tu ejercicio de hoy")
            : t("Tus {count} ejercicios", { count: number.format(exercises.length) })}
        </h2>
        <span>{t("{minutes} min", { minutes: number.format(minutes) })}</span>
      </div>
      <ol className="ex-items">
        {exercises.map((exercise, index) => (
          <ExerciseCard key={`${exercise.id}-${index}`} exercise={exercise} fallback={fallback} />
        ))}
      </ol>
    </section>
  );
}
