import { IonButton, IonIcon } from "@ionic/react";
import {
  alertCircle, arrowForward, arrowUpCircle, calendarOutline, checkmarkCircle, ellipseOutline, flagOutline, flameOutline,
  heartOutline, informationCircle, leafOutline, lockClosed, playCircleOutline, restaurantOutline,
  returnUpBackOutline, scaleOutline, shieldCheckmarkOutline, speedometerOutline, timeOutline, walkOutline,
} from "ionicons/icons";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { useI18n } from "../../../i18n/I18nContext";
import {
  addPlanDays, formatPlanDate, goalShare, PACE_LABEL, PACE_STEPS, paceBlockerAction, paceBlockerText, paceLimitWaits,
  paceLimitWindowed, paceRules, paceSlowerBlockerText, type PaceLevelInfo, type PaceStatusTone, type PaceWeight,
} from "./home-pace";
import { usePaceNumber } from "./usePaceNumber";
import type { MotorPaceCode, MotorPaceOption, MotorPaceReview } from "./motor-pace-api";

/** Un ícono por nivel: de la hoja tranquila a la llama. */
const PACE_ICON: Record<MotorPaceCode, string> = { s: leafOutline, m: walkOutline, max: flameOutline };

/** Ícono de cada condición para acelerar (ids de `paceRules`). */
const RULE_ICON: Record<string, string> = {
  goal: flagOutline, wait: calendarOutline, weight: scaleOutline, symptoms: heartOutline,
  screening: shieldCheckmarkOutline, active: playCircleOutline, floor: restaurantOutline, limit: speedometerOutline,
};

const STATUS_ICON: Record<PaceStatusTone, string> = {
  ready: arrowUpCircle, wait: timeOutline, care: heartOutline, info: informationCircle, done: checkmarkCircle,
};

/** Titular del estado de hoy: ícono, una frase y un dato. */
export function PaceStatus({ tone, title, line }: { tone: PaceStatusTone; title: string; line: string }) {
  return (
    <section className="hm2-pc-status" data-tone={tone}>
      <span className="hm2-pc-status-icon" aria-hidden="true"><IonIcon icon={STATUS_ICON[tone]} /></span>
      <span className="hm2-pc-status-copy">
        <strong>{title}</strong>
        <span>{line}</span>
      </span>
    </section>
  );
}

/**
 * Los tres niveles como fichas: dónde estás hoy y, si vas a cambiar, a cuál pasas.
 * Con `onSelect` cada ficha abre una hoja con lo que implica; tocarla nunca cambia el ritmo.
 */
export function PaceLadder({ current, next, notes, selected, onSelect }: {
  current: MotorPaceCode;
  next?: MotorPaceCode;
  /** Estado bajo un nivel (p. ej. «Falta 1 condición»), ya traducido. */
  notes?: Partial<Record<MotorPaceCode, string>>;
  selected?: MotorPaceCode | null;
  onSelect?: (code: MotorPaceCode) => void;
}) {
  const { t } = useI18n();
  // Sin kcal en las fichas: son botones y Vita lee su nombre; el dato de salud vive en la hoja.
  return (
    <ol className="hm2-pc-ladder" tabIndex={-1} data-vita-plan-read="pace" aria-label={t("Niveles de ritmo")}
      data-interactive={onSelect ? "" : undefined}>
      {PACE_STEPS.map((step) => {
        const now = step.code === current;
        const upcoming = step.code === next;
        const note = notes?.[step.code];
        const status = upcoming ? t("Desde mañana") : now ? t("Ahora") : note ?? t(step.hint);
        const content = (
          <>
            <span className="hm2-pc-ladder-icon" aria-hidden="true"><IonIcon icon={PACE_ICON[step.code]} /></span>
            <strong>{t(step.name)}</strong>
            <span className="hm2-pc-ladder-sub">
              {note && !upcoming && <IonIcon icon={lockClosed} aria-hidden="true" />}
              {status}
            </span>
          </>
        );
        return (
          <li key={step.code} data-now={now || undefined} data-next={upcoming || undefined}
            data-locked={(note && !upcoming) || undefined} data-selected={step.code === selected || undefined}
            aria-current={now ? "step" : undefined}>
            {onSelect ? (
              <button type="button" className="hm2-pc-ladder-btn" aria-haspopup="dialog" onClick={() => onSelect(step.code)}>
                {content}
              </button>
            ) : <span className="hm2-pc-ladder-btn">{content}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Hoja con lo que implica el nivel tocado: si es el de hoy, si se puede pasar mañana y, si no,
 * qué falta y qué puede hacer la persona. Sus acciones solo llevan al paso que confirma:
 * el ritmo se cambia únicamente con la confirmación sostenida o la alerta de bajar.
 */
export function PaceLevelSheet({ review, info, open, busy, onClose, onDidDismiss, onConfirm, onSlower, onLogWeight, onChangeGoal }: {
  review: MotorPaceReview;
  info: PaceLevelInfo | null;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
  /** Lleva a la tarjeta «Confirmar el cambio». */
  onConfirm: () => void;
  /** Abre la alerta para bajar un nivel. */
  onSlower: () => void;
  onLogWeight: () => void;
  onChangeGoal: () => void;
}) {
  const { t, lang } = useI18n();
  const number = usePaceNumber();
  const lower = (code: MotorPaceCode) => t(PACE_LABEL[code]).toLowerCase();
  const code = info?.code ?? review.current.pace;
  const heading = (
    <>
      <span className="hm2-pc-sheet-icon" data-pace={code} aria-hidden="true"><IonIcon icon={PACE_ICON[code]} /></span>
      {t(PACE_LABEL[code])}
    </>
  );

  let tone: "ok" | "ready" | "wait" = "wait";
  let status = "";
  let statusIcon = lockClosed;
  let kcal: number | null = null;
  let delta = 0;
  const lines: string[] = [];
  let action: { label: string; run: () => void } = { label: t("Entendido"), run: onClose };
  let pending = info && info.kind !== "now" ? info.pending : [];
  let pendingFor: MotorPaceCode | null = null;
  let symptoms = false;
  let waitDate: string | null = null;

  if (info?.kind === "now") {
    tone = "ok";
    statusIcon = checkmarkCircle;
    status = t("Tu ritmo de hoy");
    kcal = review.current.kcal;
  } else if (info) {
    const up = info.kind === "up";
    const option = up ? review.faster : review.slower;
    const ready = Boolean(info.step && option) && info.blockers.length === 0;
    if (info.skipped) {
      statusIcon = informationCircle;
      status = t(up ? "Se sube un nivel a la vez" : "Se baja un nivel a la vez");
      if (info.step) {
        lines.push(t(up ? "Primero pasas a {step}." : "Primero vuelves a {step}.", { step: lower(info.step) }));
        if (!ready) pendingFor = info.step;
      }
    } else if (ready && option) {
      kcal = option.kcal;
      delta = option.kcal - review.current.kcal;
    }
    if (ready) {
      tone = "ready";
      if (!info.skipped) {
        statusIcon = up ? arrowUpCircle : returnUpBackOutline;
        status = t(up ? "Disponible desde mañana, {date}" : "Puedes volver desde mañana, {date}",
          { date: formatPlanDate(review.fromDate, lang).replace(/\.$/, "") });
      }
      action = up
        ? { label: t("Revisar y confirmar"), run: onConfirm }
        : { label: t("Volver a {pace}", { pace: lower(info.step!) }), run: onSlower };
    } else {
      if (!info.skipped) status = t("Aún no disponible");
      if (info.final) {
        lines.push(t(up ? paceBlockerText(info.final, paceLimitWindowed(review)) : paceSlowerBlockerText(info.final),
          { limit: number.format(review.accelerationsLimit) }));
      }
      // Con un bloqueo final la única salida posible es revisar el objetivo (paceBlockerAction devuelve null si no).
      const limitWaits = up && paceLimitWaits(review);
      const next = up ? paceBlockerAction(info.blockers, limitWaits) : null;
      if (next === "weigh_in") action = { label: t("Registrar mi peso"), run: onLogWeight };
      if (next === "goal") action = { label: t("Revisar mi objetivo"), run: onChangeGoal };
      if (up && !info.final) {
        symptoms = info.blockers.includes("symptoms");
        // AWA-251: el cupo de aceleraciones de los últimos 6 meses se libera en una fecha.
        if (limitWaits) {
          lines.push(t("Ya usaste las {limit} aceleraciones de los últimos 6 meses.",
            { limit: number.format(review.accelerationsLimit) }));
        }
        if (review.fasterAvailableDate && (limitWaits ||
          info.blockers.some((blocker) => blocker === "too_early" || blocker === "cooldown" || blocker === "break"))) {
          waitDate = formatPlanDate(review.fasterAvailableDate, lang).replace(/\.$/, "");
        }
      } else {
        pending = [];
      }
    }
  }

  return (
    <PatientSheet className="hm2-pc-sheet" heading={heading} headingId="hm2-pc-sheet-title"
      isOpen={open} onRequestClose={onClose} onDidDismiss={onDidDismiss}>
      <div className="hm2-pc-sheet-body">
        {status && (
          <p className="hm2-pc-sheet-status" data-tone={tone}>
            <IonIcon icon={statusIcon} aria-hidden="true" />
            <span>{status}</span>
          </p>
        )}
        {kcal !== null && (
          <div className="hm2-pc-sheet-kcal">
            <strong className="hm2-pc-number">{number.format(kcal)}</strong>
            <span className="hm2-pc-unit">{t("kcal al día")}</span>
            {delta !== 0 && (
              <span className="hm2-pc-chip">{delta < 0
                ? t("{delta} kcal menos", { delta: number.format(-delta) })
                : t("{delta} kcal más", { delta: number.format(delta) })}</span>
            )}
          </div>
        )}
        {lines.map((line) => <p key={line} className="hm2-pc-sheet-line">{line}</p>)}
        {pending.length > 0 && (
          <div className="hm2-pc-sheet-pending">
            <p className="hm2-pc-eyebrow">
              {pendingFor ? t("Para pasar a {step} te falta", { step: lower(pendingFor) }) : t("Te falta")}
            </p>
            <PaceChecks rules={pending} />
          </div>
        )}
        {waitDate && (
          <p className="hm2-pc-sheet-line" data-icon="">
            <IonIcon icon={calendarOutline} aria-hidden="true" />
            <span>{t("Podrás subir desde el {date}.", { date: waitDate })}</span>
          </p>
        )}
        {symptoms && (
          <p className="hm2-pc-note">
            {t("Se libera tras dos semanas sin hambre ni mareo. Si te sientes así, habla con tu equipo de salud.")}
          </p>
        )}
        <IonButton expand="block" className="hm2-pc-primary" disabled={busy && action.run !== onClose} onClick={action.run}>
          {action.label}
        </IonButton>
      </div>
    </PatientSheet>
  );
}

/** Fichas de condiciones: ícono, texto corto y si ya se cumple. */
function PaceChecks({ rules }: { rules: ReturnType<typeof paceRules> }) {
  const { t } = useI18n();
  const number = usePaceNumber();
  return (
    <ul className="hm2-pc-checks">
      {rules.map((rule) => (
        <li key={rule.id} data-ok={rule.ok || undefined}>
          <span className="hm2-pc-check-icon" aria-hidden="true">
            <IonIcon icon={RULE_ICON[rule.id] ?? ellipseOutline} />
            <IonIcon className="hm2-pc-check-state" icon={rule.ok ? checkmarkCircle : alertCircle} />
          </span>
          <span className="hm2-pc-check-text">
            <span className="hm2-pc-sr">{t(rule.ok ? "Cumplida:" : "Pendiente:")} </span>
            {t(rule.text, Object.fromEntries(Object.entries(rule.params ?? {}).map(([key, value]) => [key, number.format(value)])))}
          </span>
        </li>
      ))}
    </ul>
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
              <IonIcon icon={byWeight ? scaleOutline : flagOutline} aria-hidden="true" />
              <span>
                <span>{t(byWeight ? "Peso estimado al terminar" : "Meta estimada")}</span>
                <strong>{outcome(option)}</strong>
              </span>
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
      <div className="hm2-pc-card-head">
        <h2 id="hm2-pc-road" className="hm2-pc-title">{t("Tu camino a {value} kg", { value: number.format(target) })}</h2>
        <span className="hm2-pc-fine">{t("Hoy {value} kg", { value: number.format(current) })}</span>
      </div>
      <ul className="hm2-pc-road">
        {options.map((option, index) => {
          const end = option.endWeightKg!;
          const share = goalShare(current, target, end);
          const left = Math.max(0, Math.round((end - target) * 10) / 10);
          return (
            <li key={option.pace} data-next={index === options.length - 1 || undefined}>
              <span className="hm2-pc-road-head">
                <span><IonIcon icon={PACE_ICON[option.pace]} aria-hidden="true" />{t(PACE_LABEL[option.pace])}</span>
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
      <p className="hm2-pc-fine">{t("Estimación al terminar el programa. Se ajusta con cada peso.")}</p>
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
      text: t("Tu meta pasa a {kcal} kcal y tus comidas se ajustan.", { kcal: number.format(option.kcal) }) },
    { icon: scaleOutline, title: t("Cada semana"), text: t("Registra tu peso para afinar la estimación.") },
    ...(again ? [{ icon: calendarOutline,
      title: t("Desde el {date}", { date: formatPlanDate(addPlanDays(fromDate, 14), lang).replace(/\.$/, "") }),
      text: t("Podrás subir otro nivel.") }] : []),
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
      <p className="hm2-pc-note">{t("¿Hambre o mareo? Regístralo en tu cierre del día y habla con tu equipo de salud.")}</p>
    </section>
  );
}

/** Condiciones para acelerar, cumplidas y pendientes, como fichas con ícono. */
export function PaceRules({ review }: { review: MotorPaceReview }) {
  const { t } = useI18n();
  const rules = paceRules(review);
  const met = rules.filter((rule) => rule.ok).length;
  return (
    <section className="hm2-pc-card" aria-labelledby="hm2-pc-rules">
      <div className="hm2-pc-card-head">
        <h2 id="hm2-pc-rules" className="hm2-pc-title">{t("Cómo te cuidamos")}</h2>
        <span className="hm2-pc-count" data-done={met === rules.length || undefined}>
          {t("{met} de {total} cumplidas", { met: String(met), total: String(rules.length) })}
        </span>
      </div>
      <PaceChecks rules={rules} />
    </section>
  );
}

/** Cómo funciona, para quien aún no tiene un plan que acelerar. */
export function PaceAbout() {
  const { t } = useI18n();
  const items = [
    { icon: speedometerOutline, title: "Un nivel a la vez", text: "Hay tres ritmos. Puedes subir hasta dos veces cada 6 meses y bajar cuando quieras." },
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
