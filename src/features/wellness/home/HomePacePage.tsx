import { useEffect, useRef, useState, type CSSProperties } from "react";
import { IonAlert, IonButton, IonCheckbox, IonIcon, IonSkeletonText, IonSpinner } from "@ionic/react";
import { checkmarkCircle, informationCircleOutline } from "ionicons/icons";
import paceArt from "../../../assets/quick-access/quick-pace.webp";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { ApiError } from "../../../utils/apiClient";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { useMotorDay } from "../calendar/useMotorDay";
import { HomeActionPage } from "./HomeActionPage";
import { formatPlanDate, PACE_LABEL, paceBlockerText, paceWeight, type PaceWeight } from "./home-pace";
import { PaceAbout, PaceFigures, PaceLadder, PaceRoad, PaceRules, PaceTimeline } from "./HomePaceSections";
import { changeMotorPace, type MotorPaceCode, type MotorPaceReview } from "./motor-pace-api";
import { useMotorPace, type MotorPaceState } from "./useMotorPace";
import { usePaceNumber } from "./usePaceNumber";
import "./home-pace.css";

const HOLD_MS = 1600;

/** Acelerar el plan (Inicio ▸ Para ahora, o Perfil ▸ Mi plan) como vista completa. */
export function HomePacePage() {
  const { navigate, openTests } = useApp();
  const owner = motorPlanUserId();
  const motor = useMotorDay({ historyDays: 365 });
  const { state, reload } = useMotorPace(owner, Boolean(owner));
  return (
    <HomePaceView owner={owner} state={state} weight={paceWeight(motor, owner)} onRetry={reload}
      onLogWeight={() => navigate("wellness-weight")} onChangeGoal={() => navigate("wellness-goal")}
      onViewPlan={() => motor.kind === "unlinked" ? openTests() : navigate("wellness-plan")}
      onViewMeals={() => navigate("wellness-diet")} />
  );
}

type Phase =
  | { kind: "review" }
  | { kind: "saving"; to: MotorPaceCode }
  | { kind: "done"; before: MotorPaceReview; review: MotorPaceReview; faster: boolean }
  | { kind: "failed"; message: string };

export function HomePaceView({
  owner, state, weight, onRetry, onLogWeight, onChangeGoal, onViewPlan, onViewMeals,
}: {
  owner: string | null;
  state: MotorPaceState;
  weight: PaceWeight;
  onRetry: () => void;
  onLogWeight: () => void;
  onChangeGoal: () => void;
  onViewPlan: () => void;
  onViewMeals: () => void;
}) {
  const { t, lang } = useI18n();
  const number = usePaceNumber();
  const [phase, setPhase] = useState<Phase>({ kind: "review" });
  const [understood, setUnderstood] = useState(false);
  const [confirmSlower, setConfirmSlower] = useState(false);
  const review = "review" in state ? state.review : undefined;
  const faster = review?.faster;
  const blocker = review?.fasterBlockers[0];
  const canSpeedUp = Boolean(faster && review?.fasterBlockers.length === 0);
  const canSlowDown = Boolean(review?.slower && review.slowerBlockers.length === 0);
  const saving = phase.kind === "saving";
  const unavailable = state.status === "unavailable" || !owner;

  const change = async (before: MotorPaceReview, to: MotorPaceCode, isFaster: boolean) => {
    if (!owner) return;
    setPhase({ kind: "saving", to });
    try {
      const next = await changeMotorPace(owner, to, before.ver);
      setPhase({ kind: "done", before, review: next, faster: isFaster });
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

  const primary = (label: string, action: () => void) => (
    <IonButton expand="block" className="hm2-pc-primary" onClick={action}>{t(label)}</IonButton>
  );

  if (phase.kind === "done") {
    const done = phase.review;
    const previous = done.slower && done.slowerBlockers.length === 0 ? done.slower.pace : null;
    return (
      <HomeActionPage kind="pace" title={t(phase.faster ? "Plan acelerado" : "Ritmo actualizado")}
        footer={primary("Ver mi plan de comidas", onViewMeals)}>
        <div className="hm2-pc" role="status">
          <section className="hm2-pc-hero" data-tone="done">
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <p>{t("Desde mañana, {date}, vas a {pace}.", {
              date: formatPlanDate(done.fromDate, lang), pace: t(PACE_LABEL[done.current.pace]).toLowerCase(),
            })}</p>
          </section>
          <PaceLadder current={phase.before.current.pace} next={done.current.pace} />
          <PaceFigures current={done.current} changed />
          <PaceRoad weight={weight} options={[done.current]} />
          <PaceTimeline fromDate={done.fromDate} option={done.current} previous={previous}
            again={phase.faster && done.current.pace !== "max" && done.accelerationsUsed < done.accelerationsLimit} />
        </div>
      </HomeActionPage>
    );
  }

  const footer = unavailable ? primary("Ver mi plan", onViewPlan)
    : !review ? (state.status === "error" ? primary("Reintentar", onRetry) : undefined)
    : blocker === "weigh_in" ? primary("Registrar mi peso", onLogWeight)
    : blocker === "goal" || blocker === "no_target" ? primary("Revisar mi objetivo", onChangeGoal)
    : undefined;

  const date = review?.fasterAvailableDate ? formatPlanDate(review.fasterAvailableDate, lang) : "";
  const daysLeft = review?.fasterAvailableDay ? review.fasterAvailableDay - review.today : 0;

  return (
    <HomeActionPage kind="pace" title={t("Ritmo de tu plan")} footer={footer}
      subtitle={review && !unavailable ? t(canSpeedUp
        ? "Revisa el cambio completo antes de confirmarlo."
        : "Así va tu plan y lo que necesitas para acelerar.") : undefined}>
      <div className="hm2-pc">
        {phase.kind === "failed" && <p className="hm2-pc-error" role="alert">{phase.message}</p>}
        {unavailable ? (
          <>
            <section className="hm2-pc-hero">
              <img src={paceArt} alt="" width={72} height={72} />
              <p>{t("Acelerar se activa cuando tu plan de bienestar esté en marcha.")}</p>
            </section>
            <PaceAbout />
          </>
        ) : !review ? (
          state.status === "error" ? (
            <section className="hm2-pc-hero" role="alert">
              <IonIcon icon={informationCircleOutline} aria-hidden="true" />
              <p>{t("No pudimos cargar el ritmo de tu plan.")}</p>
            </section>
          ) : (
            <div className="hm2-pc" role="status" aria-label={t("Cargando…")}>
              <IonSkeletonText animated className="hm2-pc-skel" data-size="s" />
              <IonSkeletonText animated className="hm2-pc-skel" data-size="l" />
              <IonSkeletonText animated className="hm2-pc-skel" data-size="l" />
            </div>
          )
        ) : (
          <>
            {canSpeedUp && faster ? (
              <section className="hm2-pc-hero">
                <img src={paceArt} alt="" width={72} height={72} />
                <p>
                  {/* "Antes" solo se promete si la fecha estimada de verdad se adelanta. */}
                  {t(faster.goalDay !== null && (review.current.goalDay === null || faster.goalDay < review.current.goalDay)
                    ? "Desde mañana, {date}, tu plan sube un nivel de exigencia. Tu programa sigue durando 365 días: llegarías antes a tu meta."
                    : "Desde mañana, {date}, tu plan sube un nivel de exigencia. Tu programa sigue durando 365 días: avanzarías más hacia tu meta.",
                    { date: formatPlanDate(review.fromDate, lang) })}
                </p>
              </section>
            ) : blocker && (
              <section className="hm2-pc-hero" data-tone="wait">
                <img src={paceArt} alt="" width={72} height={72} />
                <div>
                  {daysLeft > 0 && (
                    <strong>{daysLeft === 1 ? t("Falta 1 día") : t("Faltan {count} días", { count: number.format(daysLeft) })}</strong>
                  )}
                  {/* "28 de dic." cierra la frase: sin quitar su punto quedarían dos seguidos. */}
                  <p>{t(paceBlockerText(blocker), { date: date.replace(/\.$/, ""), limit: number.format(review.accelerationsLimit) })}</p>
                </div>
              </section>
            )}
            <PaceLadder current={review.current.pace} next={canSpeedUp ? faster?.pace : undefined} />
            <PaceFigures current={review.current} next={canSpeedUp ? faster ?? undefined : undefined} />
            <PaceRoad weight={weight} options={canSpeedUp && faster ? [review.current, faster] : [review.current]} />
            {canSpeedUp && faster && (
              <PaceTimeline fromDate={review.fromDate} option={faster} previous={review.current.pace}
                again={faster.pace !== "max" && review.accelerationsUsed + 1 < review.accelerationsLimit} />
            )}
            {/* Sin un objetivo que admita acelerar, las demás condiciones no aportan. */}
            {blocker !== "goal" && blocker !== "no_target" && <PaceRules review={review} />}
            {canSlowDown && review.slower && (
              <section className="hm2-pc-card" aria-labelledby="hm2-pc-slower">
                <h2 id="hm2-pc-slower" className="hm2-pc-title">{t("¿Prefieres ir con más calma?")}</h2>
                <p className="hm2-pc-fine">{t("Desde mañana tu meta diaria sería de {kcal} kcal.", { kcal: number.format(review.slower.kcal) })}</p>
                <IonButton fill="outline" expand="block" className="hm2-pc-slower" disabled={saving}
                  onClick={() => setConfirmSlower(true)}>
                  {saving && phase.to === review.slower.pace ? <IonSpinner name="crescent" />
                    : t("Volver a {pace}", { pace: t(PACE_LABEL[review.slower.pace]).toLowerCase() })}
                </IonButton>
              </section>
            )}
            {/* Sin pie fijo: se confirma al final, después de haber pasado por todo el cambio. */}
            {canSpeedUp && faster && (
              <section className="hm2-pc-card" aria-labelledby="hm2-pc-confirm">
                <h2 id="hm2-pc-confirm" className="hm2-pc-title">{t("Confirmar el cambio")}</h2>
                <IonCheckbox className="hm2-pc-check" labelPlacement="end" justify="start" checked={understood}
                  disabled={saving} onIonChange={(event) => setUnderstood(event.detail.checked)}>
                  {t("Entiendo que comeré menos y que puedo volver a mi ritmo anterior cuando quiera.")}
                </IonCheckbox>
                <HoldToConfirm disabled={!understood || saving} busy={saving && phase.to === faster.pace}
                  onConfirm={() => void change(review, faster.pace, true)}
                  label={t("Mantén presionado para acelerar")} holdingLabel={t("Sigue presionando…")}
                  hint={understood ? undefined : t("Marca la casilla para activar el botón.")} />
              </section>
            )}
          </>
        )}
      </div>
      {review?.slower && (
        <IonAlert isOpen={confirmSlower} onDidDismiss={() => setConfirmSlower(false)}
          header={t("¿Volver a {pace}?", { pace: t(PACE_LABEL[review.slower.pace]).toLowerCase() })}
          message={t("Desde mañana tu meta diaria será de {kcal} kcal.", { kcal: number.format(review.slower.kcal) })}
          buttons={[
            { text: t("Cancelar"), role: "cancel" },
            { text: t("Volver"), handler: () => { void change(review, review.slower!.pace, false); } },
          ]} />
      )}
    </HomeActionPage>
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
      {hint && <p id="hm2-pace-hold-hint" className="hm2-pc-hint">{hint}</p>}
    </div>
  );
}
