import { useEffect, useRef, useState, type CSSProperties } from "react";
import { IonAlert, IonButton, IonCheckbox, IonIcon, IonSkeletonText, IonSpinner } from "@ionic/react";
import { informationCircleOutline } from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { ApiError } from "../../../utils/apiClient";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { useMotorDay } from "../calendar/useMotorDay";
import { HomeActionPage } from "./HomeActionPage";
import {
  formatPlanDate, PACE_LABEL, paceBlockerAction, paceLadderNote, paceLevelInfo, paceLimitWaits, paceStatus, paceWeight,
  type PaceWeight,
} from "./home-pace";
import {
  PaceAbout, PaceFigures, PaceLadder, PaceLevelSheet, PaceRoad, PaceRules, PaceStatus, PaceTimeline,
} from "./HomePaceSections";
import { changeMotorPace, type MotorPaceCode, type MotorPaceReview } from "./motor-pace-api";
import { useMotorPace, type MotorPaceState } from "./useMotorPace";
import { usePaceNumber } from "./usePaceNumber";
import "./home-pace.css";

const HOLD_MS = 1600;
const ATTENTION_MS = 1600;

/** Lleva una tarjeta a la vista y le pasa el foco, respetando Reducir movimiento. */
function reveal(card: HTMLElement | null, focus: HTMLElement | null) {
  if (!card) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView?.({ behavior: reduce ? "instant" : "smooth", block: "center" });
  focus?.focus({ preventScroll: true });
}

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
  const [selected, setSelected] = useState<MotorPaceCode | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /** Lo que se hace al terminar de cerrar la hoja (llevar a confirmar, abrir la alerta, navegar). */
  const afterSheet = useRef<(() => void) | null>(null);
  const [attention, setAttention] = useState(false);
  const confirmCard = useRef<HTMLElement>(null);
  const confirmTitle = useRef<HTMLHeadingElement>(null);
  const review = "review" in state ? state.review : undefined;
  const faster = review?.faster;
  const blocker = review?.fasterBlockers[0];
  const canSpeedUp = Boolean(faster && review?.fasterBlockers.length === 0);
  const canSlowDown = Boolean(review?.slower && review.slowerBlockers.length === 0);
  const saving = phase.kind === "saving";
  const unavailable = state.status === "unavailable" || !owner;
  const action = review ? paceBlockerAction(review.fasterBlockers, paceLimitWaits(review)) : null;

  useEffect(() => {
    if (!attention) return;
    const timer = window.setTimeout(() => setAttention(false), ATTENTION_MS);
    return () => window.clearTimeout(timer);
  }, [attention]);

  const goToConfirm = () => {
    setAttention(true);
    reveal(confirmCard.current, confirmTitle.current);
  };
  const openLevel = (code: MotorPaceCode) => {
    afterSheet.current = null;
    setSelected(code);
    setSheetOpen(true);
  };
  /** Cierra la hoja y, cuando ya no está, sigue con la acción elegida. */
  const closeSheet = (then?: () => void) => {
    afterSheet.current = then ?? null;
    setSheetOpen(false);
  };
  const sheetClosed = () => {
    const then = afterSheet.current;
    afterSheet.current = null;
    setSelected(null);
    // Ionic devuelve el foco a la ficha que abrió la hoja; la acción va después para que su foco gane.
    if (then) window.setTimeout(then, 0);
  };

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
          <PaceStatus tone="done" title={t(phase.faster ? "¡Listo! Subiste de nivel" : "¡Listo! Ritmo actualizado")}
            line={t("Desde mañana, {date}, vas a {pace}.", {
              date: formatPlanDate(done.fromDate, lang), pace: t(PACE_LABEL[done.current.pace]).toLowerCase(),
            })} />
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
    : action === "weigh_in" ? primary("Registrar mi peso", onLogWeight)
    : action === "goal" ? primary("Revisar mi objetivo", onChangeGoal)
    : undefined;

  const daysLeft = review?.fasterAvailableDay ? review.fasterAvailableDay - review.today : 0;
  const note = review ? paceLadderNote(review, lang) : null;
  const notes = note && faster ? { [faster.pace]: t(note.text, note.params) } : undefined;
  const status = review ? paceStatus(review, canSpeedUp, daysLeft, lang) : null;

  return (
    <HomeActionPage kind="pace" title={t("Ritmo de tu plan")} footer={footer}>
      <div className="hm2-pc">
        {phase.kind === "failed" && <p className="hm2-pc-error" role="alert">{phase.message}</p>}
        {unavailable ? (
          <>
            <PaceStatus tone="info" title={t("Primero, tu plan")}
              line={t("Acelerar se activa cuando tu plan de bienestar esté en marcha.")} />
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
            {status && (
              <PaceStatus tone={status.tone} title={t(status.title, status.params)} line={t(status.line, status.params)} />
            )}
            <div className="hm2-pc-levels">
              <PaceLadder current={review.current.pace} next={canSpeedUp ? faster?.pace : undefined}
                selected={sheetOpen ? selected : null} onSelect={openLevel} notes={notes} />
              <p className="hm2-pc-hint">{t("Toca un nivel para ver detalles.")}</p>
            </div>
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
                <p className="hm2-pc-fine">{t("{kcal} kcal al día desde mañana.", { kcal: number.format(review.slower.kcal) })}</p>
                <IonButton fill="outline" expand="block" className="hm2-pc-slower" disabled={saving}
                  onClick={() => setConfirmSlower(true)}>
                  {saving && phase.to === review.slower.pace ? <IonSpinner name="crescent" />
                    : t("Volver a {pace}", { pace: t(PACE_LABEL[review.slower.pace]).toLowerCase() })}
                </IonButton>
              </section>
            )}
            {/* Sin pie fijo: se confirma al final, después de haber pasado por todo el cambio. */}
            {canSpeedUp && faster && (
              <section ref={confirmCard} className="hm2-pc-card" aria-labelledby="hm2-pc-confirm"
                data-attention={attention || undefined}>
                <h2 id="hm2-pc-confirm" ref={confirmTitle} tabIndex={-1} className="hm2-pc-title">{t("Confirmar el cambio")}</h2>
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
      {review && (
        <PaceLevelSheet review={review} info={selected ? paceLevelInfo(review, selected) : null} open={sheetOpen}
          busy={saving} onClose={() => closeSheet()} onDidDismiss={sheetClosed}
          onConfirm={() => closeSheet(goToConfirm)} onSlower={() => closeSheet(() => setConfirmSlower(true))}
          onLogWeight={() => closeSheet(onLogWeight)} onChangeGoal={() => closeSheet(onChangeGoal)} />
      )}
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
