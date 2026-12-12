import type { CSSProperties } from "react";
import { IonIcon } from "@ionic/react";
import { lockClosed } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { PHASES } from "./exercise-catalog";
import { TOTAL_WEEKS, type NextUnlock } from "./exercise-plan";
import { ExerciseDemo } from "./ExerciseList";

/**
 * Tu camino: la barra de las 4 fases del año con la actual marcada y los
 * próximos ejercicios por desbloquear, con candado y semana, como algo que
 * se gana.
 */
export function ExerciseRoadmap({ week, phaseLevel, unlocks }: {
  week: number;
  phaseLevel: number;
  unlocks: NextUnlock[];
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang);
  const en = lang === "en";
  const current = PHASES.find((phase) => phase.level === phaseLevel) ??
    PHASES.find((phase) => week >= phase.from && week <= phase.to) ?? PHASES[0];
  const next = PHASES.find((phase) => phase.from > current.to);
  const summary = [
    t("Fase {phase}, semana {week} de {total}.", {
      phase: current.name[en ? 1 : 0], week: number.format(week), total: number.format(TOTAL_WEEKS),
    }),
    next ? t("La siguiente fase, {phase}, empieza en la semana {week}.", {
      phase: next.name[en ? 1 : 0], week: number.format(next.from),
    }) : "",
  ].filter(Boolean).join(" ");

  return (
    <section className="ex-roadmap" aria-labelledby="ex-roadmap-title">
      <div className="ex-section-head">
        <h2 id="ex-roadmap-title">{t("Tu camino")}</h2>
        <span>{t("Semana {week} de {total}", { week: number.format(week), total: number.format(TOTAL_WEEKS) })}</span>
      </div>
      <div className="ex-roadmap-card">
        <ol className="ex-phases" role="img" aria-label={summary}>
          {PHASES.map((phase) => {
            const span = phase.to - phase.from + 1;
            const fill = week > phase.to ? 1 : week < phase.from ? 0 : (week - phase.from + 1) / span;
            const state = phase === current ? "is-current" : week > phase.to ? "is-past" : "";
            return (
              <li key={phase.level} className={`ex-phase ${state}`.trim()}>
                <span className="ex-phase-track">
                  <span className="ex-phase-fill" style={{ "--fill": fill } as CSSProperties} />
                </span>
                <span className="ex-phase-name" lang={lang}>{phase.name[en ? 1 : 0]}</span>
                <span className="ex-phase-weeks">
                  {t("sem. {from}–{to}", { from: number.format(phase.from), to: number.format(phase.to) })}
                </span>
              </li>
            );
          })}
        </ol>

        {unlocks.length > 0 && (
          <>
            <h3 className="ex-unlocks-title">{t("Próximos desbloqueos")}</h3>
            <ul className="ex-unlocks">
              {unlocks.map((unlock) => {
                const left = Math.max(1, unlock.week - week);
                return (
                  <li key={unlock.id} className="ex-unlock">
                    <span className="ex-unlock-art">
                      <ExerciseDemo id={unlock.id} className="ex-unlock-demo" />
                      <span className="ex-unlock-lock" aria-hidden="true"><IonIcon icon={lockClosed} /></span>
                    </span>
                    <span className="ex-unlock-copy">
                      <strong>{unlock.name[en ? "en" : "es"]}</strong>
                      <span>
                        {left === 1 ? t("Se desbloquea la próxima semana")
                          : t("Se desbloquea en {weeks} semanas", { weeks: number.format(left) })}
                      </span>
                    </span>
                    <span className="ex-unlock-week">{t("Semana {week}", { week: number.format(unlock.week) })}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
