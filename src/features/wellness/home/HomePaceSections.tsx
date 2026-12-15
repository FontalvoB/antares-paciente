import { IonIcon } from "@ionic/react";
import {
  arrowForward, calendarOutline, checkmarkCircle, ellipseOutline, restaurantOutline, returnUpBackOutline,
  scaleOutline, speedometerOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { addPlanDays, formatPlanDate, goalShare, PACE_LABEL, PACE_STEPS, paceRules, type PaceWeight } from "./home-pace";
import { usePaceNumber } from "./usePaceNumber";
import type { MotorPaceCode, MotorPaceOption, MotorPaceReview } from "./motor-pace-api";

/** Los tres niveles: dónde estás hoy y, si vas a cambiar, a cuál pasas. */
export function PaceLadder({ current, next }: { current: MotorPaceCode; next?: MotorPaceCode }) {
  const { t } = useI18n();
  return (
    <ol className="hm2-pc-ladder" tabIndex={-1} data-vita-plan-read="pace" aria-label={t("Niveles de ritmo")}>
      {PACE_STEPS.map((step) => {
        const mark = step.code === next ? "Desde mañana" : step.code === current ? "Ahora" : null;
        return (
          <li key={step.code} data-now={step.code === current || undefined} data-next={step.code === next || undefined}
            aria-current={step.code === current ? "step" : undefined}>
            <span className="hm2-pc-ladder-bar" aria-hidden="true" />
            <strong>{t(step.name)}</strong>
            <span>{mark ? t(mark) : t(step.hint)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Calorías y resultado estimado: hoy, o hoy frente a mañana. */
export function PaceFigures({ current, next, changed }: {
  current: MotorPaceOption;
  next?: MotorPaceOption;
  /** El cambio ya se confirmó: `current` es lo que regirá desde mañana. */
  changed?: boolean;
}) {
  const { t, lang } = useI18n();
  const number = usePaceNumber();
  const byWeight = !current.goalDate && !next?.goalDate && current.endWeightKg !== null &&
    (!next || next.endWeightKg !== null);
  const outcome = (option: MotorPaceOption) => byWeight
    ? t("{value} kg", { value: number.format(option.endWeightKg!) })
    : option.goalDate ? formatPlanDate(option.goalDate, lang, true) : t("Después de este plan");
  const delta = next ? current.kcal - next.kcal : 0;
  const columns = next ? [{ head: "Ahora", option: current }, { head: "Desde mañana", option: next }]
    : [{ head: changed ? "Desde mañana" : "Hoy", option: current }];
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-figures">
      <h2 id="hm2-pc-figures" className="hm2-pc-title">{t(next ? "Lo que cambia" : changed ? "Tu nuevo plan" : "Tu plan hoy")}</h2>
      <div className="hm2-pc-figures" data-compare={next ? "" : undefined}>
        {columns.map(({ head, option }) => (
          <div key={head} className="hm2-pc-figure" data-next={head === "Desde mañana" || undefined}>
            <span className="hm2-pc-eyebrow">{t(head)}</span>
            <strong className="hm2-pc-number">{number.format(option.kcal)}</strong>
            <span className="hm2-pc-unit">{t("kcal al día")}</span>
            <span className="hm2-pc-outcome">
              <span>{t(byWeight ? "Peso estimado al terminar" : "Meta estimada")}</span>
              <strong>{outcome(option)}</strong>
            </span>
          </div>
        ))}
        {next && <IonIcon className="hm2-pc-arrow" icon={arrowForward} aria-hidden="true" />}
      </div>
      {delta > 0 && <p className="hm2-pc-chip">{t("{delta} kcal menos al día", { delta: number.format(delta) })}</p>}
    </section>
  );
}

/** Cuánto del camino a la meta se recorrería al terminar el programa, por ritmo. */
export function PaceRoad({ weight, options }: { weight: PaceWeight; options: MotorPaceOption[] }) {
  const { t } = useI18n();
  const number = usePaceNumber();
  if (!weight || weight.target >= weight.current || options.some((option) => option.endWeightKg === null)) return null;
  const { current, target } = weight;
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-road">
      <h2 id="hm2-pc-road" className="hm2-pc-title">{t("Tu camino a {value} kg", { value: number.format(target) })}</h2>
      <p className="hm2-pc-fine">{t("Hoy pesas {value} kg. Al terminar el programa estarías así:", { value: number.format(current) })}</p>
      <ul className="hm2-pc-road">
        {options.map((option, index) => {
          const end = option.endWeightKg!;
          const share = goalShare(current, target, end);
          const left = Math.max(0, Math.round((end - target) * 10) / 10);
          return (
            <li key={option.pace} data-next={index === options.length - 1 || undefined}>
              <span className="hm2-pc-road-head">
                <span>{t(PACE_LABEL[option.pace])}</span>
                <strong>{t("{value} kg", { value: number.format(end) })}</strong>
              </span>
              <span className="hm2-pc-track" aria-hidden="true"><span style={{ transform: `scaleX(${share})` }} /></span>
              <span className="hm2-pc-fine">
                {left > 0 ? t("{percent} % del camino · quedarían {value} kg", {
                  percent: number.format(Math.round(share * 100)), value: number.format(left),
                }) : t("Llegarías a tu meta")}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="hm2-pc-fine">{t("Es una estimación. Se ajusta con cada peso que registres.")}</p>
    </section>
  );
}

/** Qué pasa después de confirmar, en orden. */
export function PaceTimeline({ fromDate, option, again, previous }: {
  /** Primer día en que rige el cambio. */
  fromDate: string;
  /** El ritmo que regirá. */
  option: MotorPaceOption;
  /** Quedará otra aceleración disponible dos semanas después. */
  again: boolean;
  /** El ritmo al que se puede volver. */
  previous: MotorPaceCode | null;
}) {
  const { t, lang } = useI18n();
  const number = usePaceNumber();
  const items = [
    { icon: restaurantOutline, title: formatPlanDate(fromDate, lang),
      text: t("Tu meta diaria pasa a {kcal} kcal y tus comidas se ajustan.", { kcal: number.format(option.kcal) }) },
    { icon: scaleOutline, title: t("Cada semana"),
      text: t("Registra tu peso: la estimación se recalcula con tus datos reales.") },
    ...(again ? [{ icon: calendarOutline,
      title: t("Desde el {date}", { date: formatPlanDate(addPlanDays(fromDate, 14), lang).replace(/\.$/, "") }),
      text: t("Podrás revisar si quieres subir un nivel más.") }] : []),
    ...(previous ? [{ icon: returnUpBackOutline, title: t("Cuando quieras"),
      text: t("Puedes volver a {pace}, sin límite de veces.", { pace: t(PACE_LABEL[previous]).toLowerCase() }) }] : []),
  ];
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-next">
      <h2 id="hm2-pc-next" className="hm2-pc-title">{t("Qué pasa después")}</h2>
      <ul className="hm2-pc-timeline">
        {items.map((item) => (
          <li key={item.title}>
            <span className="hm2-pc-dot" aria-hidden="true"><IonIcon icon={item.icon} /></span>
            <span><strong>{item.title}</strong><span>{item.text}</span></span>
          </li>
        ))}
      </ul>
      <p className="hm2-pc-note">{t("Si sientes hambre o mareo, regístralo en tu cierre del día y habla con tu equipo de salud.")}</p>
    </section>
  );
}

/** Condiciones para acelerar, cumplidas y pendientes. */
export function PaceRules({ review }: { review: MotorPaceReview }) {
  const { t } = useI18n();
  const number = usePaceNumber();
  const rules = paceRules(review);
  const met = rules.filter((rule) => rule.ok).length;
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-rules">
      <div className="hm2-pc-card-head">
        <h2 id="hm2-pc-rules" className="hm2-pc-title">{t("Cómo te cuidamos")}</h2>
        <span className="hm2-pc-fine">{t("{met} de {total} cumplidas", { met: String(met), total: String(rules.length) })}</span>
      </div>
      <ul className="hm2-pc-rules">
        {rules.map((rule) => (
          <li key={rule.id} data-ok={rule.ok || undefined}>
            <IonIcon icon={rule.ok ? checkmarkCircle : ellipseOutline} aria-hidden="true" />
            <span>
              <span className="hm2-pc-sr">{t(rule.ok ? "Cumplida:" : "Pendiente:")} </span>
              {t(rule.text, Object.fromEntries(Object.entries(rule.params ?? {}).map(([key, value]) => [key, number.format(value)])))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Cómo funciona, para quien aún no tiene un plan que acelerar. */
export function PaceAbout() {
  const { t } = useI18n();
  const items = [
    { icon: speedometerOutline, title: "Un nivel a la vez", text: "Hay tres ritmos. Puedes subir hasta dos veces en tu plan." },
    { icon: calendarOutline, title: "Tu programa sigue en 365 días", text: "El cambio empieza al día siguiente y no toca tus días anteriores." },
    { icon: returnUpBackOutline, title: "Siempre puedes volver", text: "Bajar el ritmo está disponible sin límite." },
  ];
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-about">
      <h2 id="hm2-pc-about" className="hm2-pc-title">{t("Cómo funciona")}</h2>
      <ul className="hm2-pc-timeline">
        {items.map((item) => (
          <li key={item.title}>
            <span className="hm2-pc-dot" aria-hidden="true"><IonIcon icon={item.icon} /></span>
            <span><strong>{t(item.title)}</strong><span>{t(item.text)}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
