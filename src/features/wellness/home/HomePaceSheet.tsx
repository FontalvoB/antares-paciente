import { useEffect, useRef, useState, type CSSProperties } from "react";
import { IonAlert, IonButton, IonCheckbox, IonIcon, IonSkeletonText, IonSpinner } from "@ionic/react";
import { arrowForward, checkmarkCircle } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { ApiError } from "../../../utils/apiClient";
import { HomeActionSheet, type HomeActionSheetState } from "./HomeActionSheet";
import { formatPlanDate, PACE_LABEL, paceBlockerText } from "./home-pace";
import { changeMotorPace, type MotorPaceCode, type MotorPaceOption, type MotorPaceReview } from "./motor-pace-api";
import type { MotorPaceState } from "./useMotorPace";
import "./home-pace.css";

const HOLD_MS = 1600;

type Phase =
  | { kind: "review" }
  | { kind: "saving"; to: MotorPaceCode }
  | { kind: "done"; review: MotorPaceReview; faster: boolean }
  | { kind: "failed"; message: string };

type Props = HomeActionSheetState & {
  owner: string | null;
  state: MotorPaceState;
  onRetry: () => void;
  onLogWeight: () => void;
  onChangeGoal: () => void;
  onViewPlan: () => void;
};

/**
 * Revisión deliberada del cambio de ritmo: antes y después, consecuencias,
 * confirmación explícita y un gesto sostenido. Bajar el ritmo siempre es posible.
 */
export function HomePaceSheet({
  open, onClose, onDidDismiss, owner, state, onRetry, onLogWeight, onChangeGoal, onViewPlan,
}: Props) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const [phase, setPhase] = useState<Phase>({ kind: "review" });
  const [understood, setUnderstood] = useState(false);
  const [confirmSlower, setConfirmSlower] = useState(false);
  const review = "review" in state ? state.review : undefined;

  useEffect(() => {
    if (!open) return;
    setPhase({ kind: "review" });
    setUnderstood(false);
  }, [open]);

  const change = async (to: MotorPaceCode, ver: number, faster: boolean) => {
    if (!owner) return;
    setPhase({ kind: "saving", to });
    try {
      const next = await changeMotorPace(owner, to, ver);
      setPhase({ kind: "done", review: next, faster });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      onRetry();
      setUnderstood(false);
      setPhase({
        kind: "failed",
        message: status === 409
          ? t("Tu plan cambió mientras lo revisabas. Revisa los datos de nuevo.")
          : status === 422
            ? t("Tu plan ya no permite este cambio. Revisa el motivo abajo.")
            : t("No pudimos cambiar tu ritmo. Revisa tu conexión e inténtalo de nuevo."),
      });
    }
  };

  const title = phase.kind === "done"
    ? t(phase.faster ? "Plan acelerado" : "Ritmo actualizado")
    : t("Ritmo de tu plan");

  return (
    <HomeActionSheet kind="pace" title={title} open={open} onClose={onClose} onDidDismiss={onDidDismiss}>
      {phase.kind === "done" ? (
        <PaceDone review={phase.review} onClose={onClose} />
      ) : state.status === "unavailable" || !owner ? (
        <div className="hm2-pace-panel">
          <p className="hm2-pace-lead">{t("Acelerar se activa cuando tu plan de bienestar esté en marcha.")}</p>
          <IonButton expand="block" className="hm2-sheet-primary" onClick={onViewPlan}>{t("Ver mi plan")}</IonButton>
        </div>
      ) : !review ? (
        state.status === "error" ? (
          <div className="hm2-pace-panel" role="alert">
            <p className="hm2-pace-lead">{t("No pudimos cargar el ritmo de tu plan.")}</p>
            <IonButton expand="block" className="hm2-sheet-primary" onClick={onRetry}>{t("Reintentar")}</IonButton>
          </div>
        ) : (
          <div className="hm2-pace-panel" role="status" aria-label={t("Cargando…")}>
            <IonSkeletonText animated className="hm2-pace-skeleton" />
            <IonSkeletonText animated className="hm2-pace-skeleton-table" />
          </div>
        )
      ) : (
        <PaceReview review={review} phase={phase} understood={understood} onUnderstood={setUnderstood}
          onFaster={() => review.faster && change(review.faster.pace, review.ver, true)}
          onSlower={() => setConfirmSlower(true)} onLogWeight={onLogWeight} onChangeGoal={onChangeGoal} onClose={onClose} />
      )}
      {review?.slower && (
        <IonAlert isOpen={confirmSlower} onDidDismiss={() => setConfirmSlower(false)}
          header={t("¿Volver a {pace}?", { pace: t(PACE_LABEL[review.slower.pace]).toLowerCase() })}
          message={t("Desde mañana tu meta diaria será de {kcal} kcal.", { kcal: number.format(review.slower.kcal) })}
          buttons={[
            { text: t("Cancelar"), role: "cancel" },
            { text: t("Volver"), handler: () => { void change(review.slower!.pace, review.ver, false); } },
          ]} />
      )}
    </HomeActionSheet>
  );
}

function PaceReview({ review, phase, understood, onUnderstood, onFaster, onSlower, onLogWeight, onChangeGoal, onClose }: {
  review: MotorPaceReview;
  phase: Phase;
  understood: boolean;
  onUnderstood: (value: boolean) => void;
  onFaster: () => void;
  onSlower: () => void;
  onLogWeight: () => void;
  onChangeGoal: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const tomorrow = formatPlanDate(review.fromDate, lang);
  const faster = review.faster;
  const blocker = review.fasterBlockers[0];
  const canSpeedUp = Boolean(faster && review.fasterBlockers.length === 0);
  const canSlowDown = Boolean(review.slower && review.slowerBlockers.length === 0);
  const saving = phase.kind === "saving";
  const left = Math.max(0, review.accelerationsLimit - review.accelerationsUsed);

  return (
    <div className="hm2-pace-panel">
      {phase.kind === "failed" && <p className="hm2-pace-error" role="alert">{phase.message}</p>}
      {canSpeedUp && faster ? (
        <>
          <p className="hm2-pace-lead">
            {/* "Antes" solo se promete si la fecha estimada de verdad se adelanta. */}
            {t(reachesSooner(review.current, faster)
              ? "Desde mañana, {date}, tu plan sube un nivel de exigencia. Tu programa sigue durando 365 días: llegarías antes a tu meta."
              : "Desde mañana, {date}, tu plan sube un nivel de exigencia. Tu programa sigue durando 365 días: avanzarías más hacia tu meta.",
              { date: tomorrow })}
          </p>
          <PaceCompare current={review.current} next={faster} />
          <ul className="hm2-pace-terms">
            <li>{t("Comerás {delta} kcal menos al día. El plan nunca baja de {floor} kcal.", {
              delta: number.format(review.current.kcal - faster.kcal), floor: number.format(review.floorKcal),
            })}</li>
            <li>{t("Si sientes hambre o mareo, regístralo en tu cierre del día: el plan deja de recortar y puedes volver a tu ritmo anterior cuando quieras.")}</li>
            <li>{t("Te quedan {left} de {limit} aceleraciones en este plan. Después de acelerar, espera dos semanas para volver a hacerlo.", {
              left: number.format(left), limit: number.format(review.accelerationsLimit),
            })}</li>
          </ul>
          <IonCheckbox className="hm2-pace-check" labelPlacement="end" justify="start" checked={understood}
            disabled={saving} onIonChange={(event) => onUnderstood(event.detail.checked)}>
            {t("Entiendo que comeré menos y que puedo volver a mi ritmo anterior cuando quiera.")}
          </IonCheckbox>
          <HoldToConfirm disabled={!understood || saving} busy={saving} onConfirm={onFaster}
            label={t("Mantén presionado para acelerar")} holdingLabel={t("Sigue presionando…")}
            hint={understood ? undefined : t("Marca la casilla para continuar.")} />
        </>
      ) : (
        <>
          {/* Sin meta que perseguir, una "fecha estimada" confundiría. */}
          <PaceCurrent review={review} showGoal={blocker !== "goal" && blocker !== "no_target" && blocker !== "maintain"} />
          {blocker && (
            <p className="hm2-pace-reason">
              {t(paceBlockerText(blocker), {
                // "28 de dic." cierra la frase: sin esto quedarían dos puntos seguidos.
                date: review.fasterAvailableDate ? formatPlanDate(review.fasterAvailableDate, lang).replace(/\.$/, "") : "",
                limit: number.format(review.accelerationsLimit),
              })}
            </p>
          )}
          {blocker === "weigh_in" ? (
            <IonButton expand="block" className="hm2-sheet-primary" onClick={onLogWeight}>{t("Registrar mi peso")}</IonButton>
          ) : blocker === "goal" || blocker === "no_target" ? (
            <IonButton expand="block" className="hm2-sheet-primary" onClick={onChangeGoal}>{t("Revisar mi objetivo")}</IonButton>
          ) : !canSlowDown && (
            <IonButton expand="block" className="hm2-sheet-primary" onClick={onClose}>{t("Entendido")}</IonButton>
          )}
        </>
      )}
      {canSlowDown && review.slower && (
        <IonButton fill="clear" expand="block" className="hm2-pace-slower" disabled={saving} onClick={onSlower}>
          {saving && phase.to === review.slower.pace ? <IonSpinner name="crescent" /> : (
            t("Volver a {pace}", { pace: t(PACE_LABEL[review.slower.pace]).toLowerCase() })
          )}
        </IonButton>
      )}
    </div>
  );
}

function PaceCurrent({ review, showGoal }: { review: MotorPaceReview; showGoal: boolean }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  return (
    <dl className="hm2-pace-current">
      <div><dt>{t("Ritmo actual")}</dt><dd>{t(PACE_LABEL[review.current.pace])}</dd></div>
      <div><dt>{t("Calorías al día")}</dt><dd>{t("{value} kcal", { value: number.format(review.current.kcal) })}</dd></div>
      {showGoal && <PaceOutcome option={review.current} />}
    </dl>
  );
}

function PaceCompare({ current, next }: { current: MotorPaceOption; next: MotorPaceOption }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  // Si ningún ritmo alcanza la meta dentro del plan, dos "Después de este plan" no comparan nada.
  const byWeight = !current.goalDate && !next.goalDate && current.endWeightKg !== null && next.endWeightKg !== null;
  const rows = [
    { label: t("Calorías al día"), now: t("{value} kcal", { value: number.format(current.kcal) }),
      then: t("{value} kcal", { value: number.format(next.kcal) }) },
    byWeight
      ? { label: t("Peso estimado al terminar"), now: t("{value} kg", { value: number.format(current.endWeightKg!) }),
        then: t("{value} kg", { value: number.format(next.endWeightKg!) }) }
      : { label: t("Meta estimada"), now: goalText(current, t, lang), then: goalText(next, t, lang) },
  ];
  return (
    <table className="hm2-pace-compare">
      <thead>
        <tr>
          <td />
          <th scope="col">{t("Ahora")}<span>{t(PACE_LABEL[current.pace])}</span></th>
          <th scope="col">{t("Desde mañana")}<span>{t(PACE_LABEL[next.pace])}</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td>{row.now}</td>
            <td className="hm2-pace-next"><IonIcon icon={arrowForward} aria-hidden="true" />{row.then}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Fecha estimada de la meta o, si no cabe en el plan, el peso al que se llegaría. */
function PaceOutcome({ option }: { option: MotorPaceOption }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  return !option.goalDate && option.endWeightKg !== null ? (
    <div><dt>{t("Peso estimado al terminar")}</dt><dd>{t("{value} kg", { value: number.format(option.endWeightKg) })}</dd></div>
  ) : (
    <div><dt>{t("Meta estimada")}</dt><dd>{goalText(option, t, lang)}</dd></div>
  );
}

function reachesSooner(current: MotorPaceOption, next: MotorPaceOption) {
  return next.goalDay !== null && (current.goalDay === null || next.goalDay < current.goalDay);
}

function goalText(option: MotorPaceOption, t: ReturnType<typeof useI18n>["t"], lang: string) {
  return option.goalDate ? formatPlanDate(option.goalDate, lang, true) : t("Después de este plan");
}

function PaceDone({ review, onClose }: { review: MotorPaceReview; onClose: () => void }) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  return (
    <div className="hm2-pace-panel hm2-pace-done" role="status">
      <IonIcon className="hm2-pace-done-icon" icon={checkmarkCircle} aria-hidden="true" />
      <p className="hm2-pace-lead">
        {t("Desde mañana, {date}, vas a {pace}.", {
          date: formatPlanDate(review.fromDate, lang), pace: t(PACE_LABEL[review.current.pace]).toLowerCase(),
        })}
      </p>
      <dl className="hm2-pace-current">
        <div><dt>{t("Calorías al día")}</dt><dd>{t("{value} kcal", { value: number.format(review.current.kcal) })}</dd></div>
        <PaceOutcome option={review.current} />
      </dl>
      <p className="hm2-sheet-note">{t("Si algo no se siente bien, puedes volver a tu ritmo anterior desde aquí cuando quieras.")}</p>
      <IonButton expand="block" className="hm2-sheet-primary" onClick={onClose}>{t("Listo")}</IonButton>
    </div>
  );
}

/**
 * Confirmación sostenida: hay que mantener presionado {@link HOLD_MS} ms.
 * Funciona con el dedo, el mouse y el teclado (Espacio o Enter sostenidos).
 */
function HoldToConfirm({ disabled, busy, label, holdingLabel, hint, onConfirm }: {
  disabled: boolean;
  busy: boolean;
  label: string;
  holdingLabel: string;
  hint?: string;
  onConfirm: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | null>(null);
  const started = useRef<number | null>(null);

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    started.current = null;
    setProgress(0);
  };
  const start = () => {
    if (disabled || started.current !== null) return;
    started.current = performance.now();
    const tick = (now: number) => {
      if (started.current === null) return;
      const share = Math.min(1, (now - started.current) / HOLD_MS);
      setProgress(share);
      if (share >= 1) {
        frame.current = null;
        started.current = null;
        if ("vibrate" in navigator) navigator.vibrate?.(20);
        onConfirm();
        return;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  useEffect(() => { if (disabled) stop(); }, [disabled]);

  const holding = progress > 0 && progress < 1;
  return (
    <div className="hm2-pace-hold-wrap">
      <IonButton expand="block" className="hm2-pace-hold" disabled={disabled}
        style={{ "--hold-pct": `${Math.round(progress * 1000) / 10}%` } as CSSProperties} data-holding={holding || undefined}
        aria-describedby={hint ? "hm2-pace-hold-hint" : undefined}
        onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if ((event.key === " " || event.key === "Enter") && !event.repeat) { event.preventDefault(); start(); }
        }}
        onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") stop(); }}>
        <span className="hm2-pace-hold-label">{busy ? <IonSpinner name="crescent" /> : holding ? holdingLabel : label}</span>
      </IonButton>
      {hint && <p id="hm2-pace-hold-hint" className="hm2-sheet-note">{hint}</p>}
    </div>
  );
}
