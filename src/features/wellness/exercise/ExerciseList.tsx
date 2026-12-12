import { useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { easeEnter, seconds } from "../../../design/motion";
import { IonButton, IonBadge, IonIcon } from "@ionic/react";
import { arrowDownCircleOutline, arrowUpCircleOutline, bodyOutline, chevronDown, fitnessOutline, flagOutline, moveOutline, pauseOutline, play, timeOutline } from "ionicons/icons";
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

export function ExerciseDisclosure({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  return (
    <div ref={panel} id={id} inert={!open}>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="ex-disclosure"
            onAnimationComplete={() => {
              // Espera también al cierre de la tarjeta anterior antes de alinear el detalle.
              if (!panel.current || panel.current.inert) return;
              panel.current.parentElement?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
            }}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : seconds("base"), ease: easeEnter }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const cues = [bodyOutline, moveOutline, flagOutline];

export function TechniqueSummary({ exercise }: { exercise: PlannedExercise }) {
  const { t, lang } = useI18n();
  const { guide, dose } = exercise;
  const variants = [
    { label: t("Más fácil"), text: guide.easier[lang], icon: arrowDownCircleOutline },
    { label: t("Más difícil"), text: guide.harder[lang], icon: arrowUpCircleOutline },
  ];
  return (
    <div className="ex-tech">
      <ol>
        {guide.steps.slice(0, 3).map((step, index) => (
          <li key={index}><IonIcon icon={cues[index]} aria-hidden="true" />{step[lang]}</li>
        ))}
      </ol>
      {guide.breathing[lang] && <p><strong>{t("Respiración")}</strong> {guide.breathing[lang]}</p>}
      {dose.rir && (
        <p>{t("Deja {rir} repeticiones en reserva: termina cada serie sin llegar al límite.", { rir: dose.rir })}</p>
      )}
      <div className="ex-variants">
        {variants.map(({ label, text, icon }) => text && (
          <div key={label}>
            <strong><IonIcon icon={icon} aria-hidden="true" />{label}</strong>
            {text}
          </div>
        ))}
      </div>
    </div>
  );
}

function ExerciseCard({ exercise, fallback, open, onToggle, onStart, startLabel }: {
  exercise: PlannedExercise;
  fallback: SessionKind;
  open: boolean;
  onToggle: () => void;
  onStart?: () => void;
  startLabel: string;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const techId = useId();
  const dose = doseText(exercise, t, number);
  const rest = restText(exercise, t, number);
  const minutes = exercise.allottedMinutes;
  return (
    <li className="ex-item">
      <div className="ex-item-main">
        {!open && <ExerciseDemo id={exercise.id} fallback={fallback} className="ex-item-demo" />}
        <div className="ex-item-copy">
          <h3 className="ex-item-name" id={techId + "-name"}>{exercise.name[lang]}</h3>
          <div className="ex-item-dose">
            {dose && <IonBadge><IonIcon icon={exercise.dose.sets ? fitnessOutline : timeOutline} aria-hidden="true" />{dose}</IonBadge>}
            {open && exercise.dose.sets && minutes && (
              <IonBadge><IonIcon icon={timeOutline} aria-hidden="true" />{t("{minutes} min", { minutes: number.format(minutes) })}</IonBadge>
            )}
            {rest && <IonBadge><IonIcon icon={pauseOutline} aria-hidden="true" />{rest}</IonBadge>}
          </div>
          <button
            type="button"
            className="ex-tech-toggle"
            aria-expanded={open}
            aria-controls={techId}
            aria-describedby={techId + "-name"}
            onClick={onToggle}
          >
            {t("Cómo se hace")}
            <IonIcon icon={chevronDown} className={open ? "is-open" : undefined} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ExerciseDisclosure id={techId} open={open}>
        <ExerciseDemo id={exercise.id} fallback={fallback} className="ex-detail-demo" />
        {onStart && (
          <IonButton expand="block" className="ex-primary" onClick={onStart}>
            <IonIcon icon={play} slot="start" aria-hidden="true" />
            {startLabel}
          </IonButton>
        )}
        <TechniqueSummary exercise={exercise} />
      </ExerciseDisclosure>
    </li>
  );
}

/** Los 4 ejercicios del día con su demo, dosis, descanso y técnica desplegable. */
export function ExerciseList({ exercises, minutes, fallback, onStart, resumeIndex }: {
  exercises: PlannedExercise[];
  minutes: number;
  onStart?: (index: number) => void;
  resumeIndex?: number;
  fallback: SessionKind;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const [selected, setSelected] = useState<number>();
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
          <ExerciseCard
            key={`${exercise.id}-${index}`}
            exercise={exercise}
            fallback={fallback}
            open={selected === index}
            onToggle={() => setSelected(selected === index ? undefined : index)}
            onStart={onStart && (() => onStart(index))}
            startLabel={resumeIndex === undefined ? t("Empezar por: {step}", { step: exercise.name[lang] })
              : t("Retomar · ejercicio {n} de {total}", {
                n: number.format(resumeIndex + 1), total: number.format(exercises.length),
              })}
          />
        ))}
      </ol>
    </section>
  );
}
