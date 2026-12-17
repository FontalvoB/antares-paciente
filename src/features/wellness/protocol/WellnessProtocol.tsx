import { CompanionOrb } from "../../../components/brand/CompanionOrb";
import { ModuleHeading } from "../../../components/shell/ModuleHeading";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { IonButton, IonIcon, IonProgressBar } from "@ionic/react";
import {
  arrowForward,
  bulbOutline,
  informationCircleOutline,
  barbellOutline,
  checkmark,
  chevronForward,
  chevronDown,
  cloudOfflineOutline,
  flameOutline,
  giftOutline,
  happyOutline,
  heartOutline,
  leafOutline,
  lockClosedOutline,
  pauseCircleOutline,
  restaurantOutline,
  ribbonOutline,
  starOutline,
} from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { waterGlass } from "../../../components/icons/water-glass";
import { useI18n } from "../../../i18n/I18nContext";
import { Screen, Scroll } from "../../../components/Screen";
import { haptics } from "../../../services/haptics";
import type { Screen as ScreenId } from "../../../types";
import { CONTENT_REVIEW_NOTICE, useMotorDay } from "../calendar/useMotorDay";
import { MOTOR_PLAN_STATE } from "../calendar/motor-plan-api";
import { useWellnessOverview } from "../home/useWellnessOverview";
import { closeProtocolDay, submitProtocolStep } from "./protocol-rewards-api";
import { stepResults, useTodayLogs } from "./protocol-results";
import { stepArt } from "./step-art";
import {
  checkinKey,
  checkinOwner,
  loadCheckins,
} from "../checkin/checkin-store";
import {
  completeProtocolStep,
  loadProtocolHistory,
  localISODate,
  TOTAL_PLAN_DAYS,
  type ProtocolStepId,
} from "../state/wellness-home-store";
import { VitaEntry, useVitaPanel } from "../vita";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import { PROTOCOL_STEP_CONTENT } from "./protocol-content";
import { MoodFace, stepColor, type Mood } from "./step-visuals";
import { StepRing } from "./StepRing";
import "../wellness.css";
import "./protocol-screen.css";

/** Qué hace cada paso y dónde se hace (módulo existente). */
const STEP_META: Record<
  ProtocolStepId,
  { icon: string; description: string; module?: ScreenId; moduleLabel?: string }
> = {
  exercise: {
    icon: barbellOutline,
    description: "Haz la sesión de hoy a tu ritmo.",
    module: "wellness-exercise",
    moduleLabel: "Ir a Ejercicio",
  },
  diet: {
    icon: restaurantOutline,
    description: "Registra tu próxima comida.",
    module: "wellness-diet",
    moduleLabel: "Ir a Nutrición",
  },
  vitals: {
    icon: heartOutline,
    description: "Anota tus medidas de hoy.",
    module: "wellness-vitals",
    moduleLabel: "Ir a Signos vitales",
  },
  emotional: {
    icon: happyOutline,
    description: "Elige la cara que refleja tu ánimo.",
  },
  chest: {
    icon: giftOutline,
    description: "Se abre cuando completas los otros cuatro pasos del día.",
  },
};

/**
 * Pregunta de «Ya lo hice» para los pasos que hoy no se completan solos:
 * Vitales siempre; Ejercicio y Dieta solo cuando la cuenta suma recompensas
 * y el Motor responde que no hay plan vinculado (404): sus módulos guardan en
 * local. Con el Motor bloqueado, en error o cargando no hay excepción.
 */
const MANUAL_QUESTION: Partial<Record<ProtocolStepId, string>> = {
  exercise: "¿Ya hiciste tu sesión de ejercicio hoy? Se cuenta como hecho.",
  diet: "¿Ya seguiste tu plan de comidas hoy? Se cuenta como hecho.",
  vitals: "¿Ya mediste tus signos vitales hoy? Se cuenta como hecho.",
};

/** El verbo dice lo que pasa al tocar (docs/agents/modules-north-star.md). */
function stepVerb(
  id: ProtocolStepId,
  t: (key: string, params?: Record<string, string>) => string,
  minutes?: number,
): string {
  if (id === "exercise")
    return minutes
      ? t("Empezar sesión · {min} min", { min: String(minutes) })
      : t("Empezar sesión");
  if (id === "diet") return t("Registrar comida");
  if (id === "vitals") return t("Medir ahora");
  if (id === "chest") return t("Abrir cofre");
  return t("¿Cómo te sientes?");
}

const MOODS: readonly { id: Mood; label: string }[] = [
  { id: "good", label: "Bien" },
  { id: "ok", label: "Normal" },
  { id: "low", label: "Bajo" },
];

type DayDot = {
  iso: string;
  letter: string;
  state: "done" | "partial" | "none" | "today";
};

export function WellnessProtocol() {
  const { user, navigate, showToast, realMode } = useApp();
  const { t, lang } = useI18n();
  const [openRow, setOpenRow] = useState<ProtocolStepId | null>(null);
  const [rowWhy, setRowWhy] = useState(false);
  const [justCompleted, setJustCompleted] = useState<ProtocolStepId>();
  const [chestXp, setChestXp] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<Mood | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const data = useWellnessOverview(user?.nombre ?? "");
  const { account, snapshot, unavailable, refresh } = data.rewards;
  const ready = !account || Boolean(snapshot);
  const loading = !ready && !unavailable;
  // Sin datos del servidor no se inventa un 0/5: solo el aviso con reintento.
  const blocked = Boolean(account) && !snapshot && unavailable;
  const motor = useMotorDay();
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const streakDays = remote?.streak ?? data.streakDays;
  const exerciseMinutes = remote?.exercise?.minutes;
  const artFor = (id: ProtocolStepId) =>
    stepArt(id, { exerciseType: remote?.exercise?.type, open: chestDone });
  const vitalsDone =
    data.protocol.find((step) => step.id === "vitals")?.done ?? false;
  const logs = useTodayLogs(
    checkinOwner(user),
    Boolean(realMode && user?.id),
    vitalsDone,
    data.plan.startDate,
  );
  const results = stepResults({
    t,
    lang,
    exercise: remote?.exercise,
    meals: logs.meals,
    vitals: logs.vitals,
    today: logs.today,
    chestOpen: data.protocol.find((step) => step.id === "chest")?.done,
  });
  const day = remote?.today ?? (motor.kind === "legacy" ? data.day : null);
  const closed = account
    ? snapshot?.today.closed || remote?.logStatus === "recorded"
    : Boolean(
        loadCheckins(checkinOwner(user))[checkinKey(localISODate(new Date()))],
      );
  const chestDone =
    data.protocol.find((step) => step.id === "chest")?.done ?? false;
  const missing = useMemo(
    () =>
      data.protocol
        .filter((step) => step.id !== "chest" && !step.done)
        .map((step) => step.id),
    [data],
  );
  const chestUnlocked = missing.length === 0;
  const vitaPanel = useVitaPanel();
  const vitaText = closed
    ? t("Tu día quedó guardado. Nos vemos mañana.")
    : chestDone
      ? t("¡Cinco pasos completos! ¿Repasamos tu día?")
      : chestUnlocked
        ? t("Tu cofre está listo")
        : vitaReason({
            t,
            lang,
            why: remote?.why,
            deload: remote?.exercise?.deload,
            streak: streakDays,
            remaining: missing.length,
          });
  // Día cerrado: ya no hay «paso de ahora», aunque queden pasos sin hacer.
  const nextStepId = closed
    ? null
    : (data.protocol.find((step) => step.id !== "chest" && !step.done)?.id ??
      (chestUnlocked && !chestDone ? "chest" : null));
  const manualSteps = new Set<ProtocolStepId>(
    account && motor.kind === "unlinked"
      ? ["vitals", "exercise", "diet"]
      : ["vitals"],
  );
  const total = data.protocol.length;
  const label = (id: ProtocolStepId) =>
    t(data.protocol.find((step) => step.id === id)?.label ?? id);
  // «Emocional y Vitales»: los pasos que faltan para abrir el cofre.
  const missingNames = new Intl.ListFormat(lang, {
    style: "long",
    type: "conjunction",
  }).format(missing.map(label));
  const missingText =
    missing.length === 1
      ? t("Te falta {steps}", { steps: missingNames })
      : t("Te faltan {steps}", { steps: missingNames });

  const announceDone = (id: ProtocolStepId, doneAfter: number) => {
    const left = Math.max(0, 4 - doneAfter);
    setAnnouncement(
      id === "chest"
        ? t("Cofre abierto. Día completo.")
        : left === 0
          ? t("{step} hecho. Tu cofre está listo.", { step: label(id) })
          : left === 1
            ? t("{step} hecho. Te falta 1 paso para abrir tu cofre.", {
                step: label(id),
              })
            : t("{step} hecho. Te faltan {n} pasos para abrir tu cofre.", {
                step: label(id),
                n: String(left),
              }),
    );
  };

  const complete = async (id: ProtocolStepId) => {
    if (account) {
      if (busy || closed || !snapshot || snapshot.today.steps[id] !== undefined)
        return;
      setBusy(true);
      try {
        const updated = await submitProtocolStep(
          account,
          snapshot.today.localDate,
          id,
        );
        if (!updated.receipt?.created) return;
        setJustCompleted(id);
        setOpenRow(null);
        setRowWhy(false);
        announceDone(id, data.protocolDone + 1);
        const points = updated.receipt.amount;
        if (id === "chest") {
          haptics.success();
        } else {
          haptics.light();
          if (points > 0)
            showToast(t("+{points} puntos", { points: String(points) }), "ok");
        }
      } catch {
        if (id === "emotional") setMood(null);
        refresh();
        showToast(t("No pudimos guardar el paso. Inténtalo de nuevo."), "warn");
      } finally {
        setBusy(false);
      }
      return;
    }
    const result = completeProtocolStep(id);
    if (!result.completed) {
      if (id === "chest" && !result.chestUnlocked) {
        showToast(t("Completa los otros pasos para abrir el cofre."), "warn");
      } else {
        showToast(t("Ese paso ya está completo hoy."), "info");
      }
      return;
    }
    setJustCompleted(id);
    setOpenRow(null);
    setRowWhy(false);
    announceDone(id, data.protocolDone + 1);
    if (id === "chest") {
      haptics.success();
      setChestXp(result.pointsEarned);
    } else if (result.dayComplete) {
      haptics.success();
      showToast(t("Día completo. Ganaste el bonus de secuencia."), "ok");
    } else {
      haptics.light();
      showToast(t("+{points} puntos", { points: "10" }), "ok");
    }
  };

  const close = async () => {
    if (!account || motor.kind !== "unlinked") {
      navigate("wellness-checkin");
      return;
    }
    if (busy || closed || !snapshot) return;
    setBusy(true);
    try {
      await closeProtocolDay(account, snapshot.today.localDate);
      haptics.success();
    } catch {
      refresh();
      showToast(t("No se pudo guardar el cierre. Inténtalo de nuevo."), "warn");
    } finally {
      setBusy(false);
    }
  };

  // Frase de estado: responde «qué hago ahora» en una línea.
  const status = (() => {
    if (closed)
      return {
        title: t("Día cerrado"),
        sub: t("Hiciste tu parte hoy. Vuelve mañana."),
      };
    if (data.protocolDone >= total) {
      return {
        title: t("¡Lo lograste!"),
        sub:
          account && !closed
            ? t("Cierra el día para sumar el bonus de secuencia.")
            : t("Tu secuencia sigue viva. El bonus de cierre ya está sumado."),
      };
    }
    if (nextStepId === "chest") {
      return {
        title: t("Tu cofre está listo"),
        sub: t("Completaste los 4 pasos. Ábrelo para cerrar tu día."),
      };
    }
    if (data.protocolDone === 0 && nextStepId) {
      return {
        title: t("Empieza tu día"),
        sub: t("Primer paso: {step}", { step: label(nextStepId) }),
      };
    }
    const left = missing.length;
    return {
      title:
        left === 1
          ? t("Te falta 1 paso para abrir tu cofre")
          : t("Te faltan {n} pasos para abrir tu cofre", { n: String(left) }),
      sub: nextStepId ? t("Ahora: {step}", { step: label(nextStepId) }) : "",
    };
  })();

  // Con cuenta y sin datos del servidor no se inventa la semana.
  const week = account && !snapshot ? null : buildWeek(lang, snapshot ?? null);
  const doneText = t("{done} de {total} pasos", {
    done: String(data.protocolDone),
    total: String(total),
  });
  const stepIndex = (id: ProtocolStepId) =>
    data.protocol.findIndex((step) => step.id === id) + 1;
  const summary = (id: ProtocolStepId) => {
    if (id === "diet") {
      return (
        <div className="pr-meals">
          <div className="pr-meal-count">
            <IonIcon icon={restaurantOutline} aria-hidden="true" />
            {t("{n} de 4 comidas", { n: String(logs.meals) })}
          </div>
          <div className="pr-water">
            <IonIcon icon={waterGlass} aria-hidden="true" />
            {t("{ml} ml de agua", { ml: String(logs.waterMl ?? 0) })}
          </div>
          <div className="pr-segments" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span
                key={index}
                className={index < logs.meals ? "is-filled" : ""}
              />
            ))}
          </div>
        </div>
      );
    }
    if (id === "exercise" && results.exercise)
      return (
        <p className="pr-session">
          <IonIcon icon={barbellOutline} aria-hidden="true" />
          {results.exercise}
        </p>
      );
    return null;
  };
  const actionsDisabled = !ready || busy || Boolean(closed) || unavailable;

  return (
    <Screen>
      <Scroll className="pr-screen">
        <header className="pr-header">
          {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
          <h1 className="pr-title"><ModuleHeading module="protocol">{t("Protocolo diario")}</ModuleHeading></h1>
          <p className="pr-date">
            {todayLabel(lang)}
            {day !== null && (
              <>
                {" · "}
                {t("Día {day} de {total}", {
                  day: String(day),
                  total: String(TOTAL_PLAN_DAYS),
                })}
              </>
            )}
          </p>
        </header>

        {account && <PlanNotice motor={motor} />}

        <div className="wl-sr-only" aria-live="polite" role="status">
          {announcement}
        </div>

        {loading ? (
          <ProtocolSkeleton label={t("Cargando tu protocolo")} />
        ) : (
          <>
            {!blocked && (
              <section className="pr-hero" aria-labelledby="pr-status-title">
                <div className="pr-hero-main">
                  <StepRing
                    steps={data.protocol}
                    size={112}
                    stroke={11}
                    label={t("Progreso del protocolo")}
                    valueText={doneText}
                  >
                    <strong key={data.protocolDone} className="pr-ring-value">
                      {data.protocolDone}
                      <span>/{total}</span>
                    </strong>
                    <span className="pr-ring-caption">{t("pasos")}</span>
                  </StepRing>
                  <div className="pr-hero-copy">
                    <h2 id="pr-status-title" className="pr-status-title">
                      {status.title}
                    </h2>
                    {status.sub && (
                      <p className="pr-status-sub">{status.sub}</p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {unavailable && (
              <section className="pr-error" role="alert">
                <IonIcon
                  icon={cloudOfflineOutline}
                  aria-hidden="true"
                  className="pr-error-ico"
                />
                <div className="pr-error-body">
                  <h2>{t("No pudimos cargar tu protocolo")}</h2>
                  <p>
                    {t(
                      "Revisa tu conexión y vuelve a intentarlo. Tus pasos guardados no se pierden.",
                    )}
                  </p>
                  <IonButton
                    fill="outline"
                    className="pr-secondary-btn"
                    onClick={refresh}
                  >
                    {t("Reintentar")}
                  </IonButton>
                </div>
              </section>
            )}

            {!unavailable && (
              <FocusCard
                key={nextStepId ?? (closed ? "closed" : "complete")}
                nextStepId={nextStepId}
                closed={Boolean(closed)}
                chestDone={chestDone}
                chestXp={account ? (snapshot?.today.steps.chest ?? 0) : chestXp}
                stepNumber={nextStepId ? stepIndex(nextStepId) : 0}
                total={total}
                stepLabel={nextStepId ? label(nextStepId) : ""}
                disabled={actionsDisabled}
                mood={mood}
                summary={nextStepId && summary(nextStepId)}
                onMood={(value) => {
                  setMood(value);
                  void complete("emotional");
                }}
                onComplete={(id) => void complete(id)}
                onModule={(screen) => navigate(screen)}
                showClose={
                  (chestDone || Boolean(closed)) &&
                  (!account || Boolean(remote) || !closed)
                }
                onClose={() => void close()}
                busy={busy}
                minutes={exerciseMinutes}
                art={nextStepId ? artFor(nextStepId) : undefined}
                manual={Boolean(nextStepId && manualSteps.has(nextStepId))}
              />
            )}
          </>
        )}

        {!loading && !blocked && (
          <VitaLine
            text={vitaText}
            onAsk={() => vitaPanel.open()}
            expanded={vitaPanel.expanded}
          />
        )}

        {!loading && !blocked && (
          <section className="pr-day" aria-labelledby="pr-day-title">
            <div className="pr-section-head">
              <h2 id="pr-day-title">{t("Tu día")}</h2>
              <span key={doneText} className="pr-count">
                {doneText}
              </span>
            </div>
            <ol className="pr-steps">
              {data.protocol.map((step, index) => {
                const meta = STEP_META[step.id];
                const isChest = step.id === "chest";
                const locked = isChest && !chestUnlocked && !step.done;
                const isNext = step.id === nextStepId;
                const expanded = openRow === step.id;
                const detailsId = `pr-step-${step.id}`;
                const earned = account
                  ? snapshot?.today.steps[step.id]
                  : undefined;
                const state = step.done
                  ? "done"
                  : isNext
                    ? "next"
                    : locked
                      ? "locked"
                      : "todo";
                const result = results[step.id];
                const art = artFor(step.id);
                const statusText = step.done
                  ? result
                    ? earned
                      ? t("{result} · +{points} puntos", {
                          result,
                          points: String(earned),
                        })
                      : result
                    : earned
                      ? t("Hecho · +{points} puntos", {
                          points: String(earned),
                        })
                      : t("Hecho")
                  : isNext
                    ? t("Ahora")
                    : locked
                      ? missingText
                      : t("Pendiente");
                const head = (
                  <>
                    <span
                      className={`pr-step-ico${art && !locked ? " has-art" : ""}${justCompleted === step.id ? " is-new" : ""}`}
                      style={
                        { "--step-c": stepColor(step.id) } as CSSProperties
                      }
                      aria-hidden="true"
                    >
                      {art && !locked ? (
                        <>
                          <img src={art} alt="" />
                          {step.done && (
                            <span className="pr-step-badge">
                              <IonIcon icon={checkmark} />
                            </span>
                          )}
                        </>
                      ) : (
                        <IonIcon
                          icon={
                            step.done
                              ? checkmark
                              : locked
                                ? lockClosedOutline
                                : meta.icon
                          }
                        />
                      )}
                    </span>
                    <span className="pr-step-text">
                      <span className="pr-step-title">{t(step.label)}</span>
                      <span className="pr-step-status">{statusText}</span>
                    </span>
                  </>
                );
                return (
                  <li
                    key={step.id}
                    className={`pr-step is-${state}`}
                    aria-current={isNext ? "step" : undefined}
                  >
                    <button
                      type="button"
                      className="pr-step-row"
                      data-vita-read={index === 0 ? "protocol-first" : undefined}
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => {
                        setRowWhy(false);
                        setOpenRow(expanded ? null : step.id);
                      }}
                    >
                      {head}
                      <IonIcon
                        icon={chevronDown}
                        className={`pr-step-chevron${expanded ? " is-open" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    <Reveal id={detailsId} open={expanded}>
                      <div
                        className="pr-step-details"
                        style={
                          { "--focus-c": stepColor(step.id) } as CSSProperties
                        }
                      >
                        {locked ? (
                          <div className="pr-lock">
                            <img src={art} alt="" />
                            <div>
                              {t("{n} de 4 pasos para abrir el cofre", {
                                n: String(4 - missing.length),
                              })}
                              <IonProgressBar
                                aria-hidden="true"
                                value={(4 - missing.length) / 4}
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            {!closed &&
                              !step.done &&
                              step.id !== "emotional" && (
                                <p className="pr-step-desc">
                                  {t(meta.description)}
                                </p>
                              )}
                            {(step.id !== "diet" ||
                              !step.done ||
                              logs.meals > 0 ||
                              logs.waterMl > 0) &&
                              summary(step.id)}
                          </>
                        )}
                        <div className="pr-step-actions">
                          {!closed && !step.done && meta.module && (
                            <IonButton
                              expand="block"
                              className="pr-primary-btn"
                              onClick={() => navigate(meta.module!)}
                            >
                              {stepVerb(step.id, t, exerciseMinutes)}
                              <IonIcon
                                slot="end"
                                icon={arrowForward}
                                aria-hidden="true"
                              />
                            </IonButton>
                          )}
                          {!closed &&
                            !step.done &&
                            manualSteps.has(step.id) && (
                              <ManualDone
                                key={String(expanded)}
                                question={t(MANUAL_QUESTION[step.id] ?? "")}
                                disabled={actionsDisabled}
                                onConfirm={() => void complete(step.id)}
                              />
                            )}
                          {!closed && step.id === "emotional" && !step.done && (
                            <MoodPicker
                              mood={mood}
                              disabled={actionsDisabled}
                              idPrefix="pr-row"
                              onPick={(value) => {
                                setMood(value);
                                void complete("emotional");
                              }}
                            />
                          )}
                          {step.done && meta.module && (
                            <IonButton
                              fill="clear"
                              className="pr-link-btn"
                              onClick={() => navigate(meta.module!)}
                            >
                              {t(meta.moduleLabel!)}
                              <IonIcon
                                slot="end"
                                icon={arrowForward}
                                aria-hidden="true"
                              />
                            </IonButton>
                          )}
                          {isNext && isChest && (
                            <IonButton
                              expand="block"
                              className="pr-primary-btn"
                              disabled={actionsDisabled}
                              onClick={() => void complete("chest")}
                            >
                              {t("Abrir cofre")}
                            </IonButton>
                          )}
                        </div>
                        {!locked && (
                          <StepWhy
                            id={step.id}
                            panelId={detailsId + "-why"}
                            open={expanded && rowWhy}
                            toggle={() => setRowWhy((value) => !value)}
                          />
                        )}
                      </div>
                    </Reveal>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {!loading && !blocked && (
          <section className="pr-streak" aria-labelledby="pr-streak-title">
            <div className="pr-section-head">
              <h2 id="pr-streak-title">{t("Tu constancia")}</h2>
            </div>
            <div className="pr-streak-card">
              {ready && typeof data.adherencePct === "number" && (
                <div className="pr-adherence">
                  <div className="pr-adherence-head">
                    <span>{t("Adherencia de los últimos 7 días")}</span>
                    <strong>{`${data.adherencePct}\u00a0%`}</strong>
                  </div>
                  <IonProgressBar
                    className="pr-adherence-bar"
                    value={Math.min(1, data.adherencePct / 100)}
                    aria-label={t("Adherencia de los últimos 7 días")}
                  />
                </div>
              )}
              <dl className="pr-stats">
                <div className="pr-stat">
                  <dt>
                    <IonIcon
                      icon={flameOutline}
                      aria-hidden="true"
                      className="pr-stat-ico is-streak"
                    />
                    {t("Racha")}
                  </dt>
                  <dd>
                    {!ready
                      ? t("No disponible")
                      : streakDays > 0
                        ? streakDays === 1
                          ? t("1 día")
                          : t("{days} días", { days: String(streakDays) })
                        : t("Empieza hoy")}
                  </dd>
                </div>
                <div className="pr-stat">
                  <dt>
                    <IonIcon
                      icon={starOutline}
                      aria-hidden="true"
                      className="pr-stat-ico is-points"
                    />
                    {t("Puntos")}
                  </dt>
                  <dd>
                    {ready
                      ? data.points.toLocaleString(
                          lang.startsWith("es") ? "es-CO" : lang,
                        )
                      : t("No disponible")}
                  </dd>
                </div>
                <div className="pr-stat">
                  <dt>
                    <IonIcon
                      icon={ribbonOutline}
                      aria-hidden="true"
                      className="pr-stat-ico is-level"
                    />
                    {t("Nivel")}
                  </dt>
                  <dd>
                    {!ready
                      ? t("No disponible")
                      : "levelName" in data && data.levelName
                        ? t("{level} · {name}", {
                            level: String(data.level),
                            name: data.levelName,
                          })
                        : String(data.level)}
                  </dd>
                </div>
              </dl>
              {ready &&
                "nextLevelAt" in data &&
                typeof data.nextLevelAt === "number" &&
                data.nextLevelAt > data.points && (
                  <div className="pr-level">
                    <p className="pr-level-head">
                      {t("Faltan {points} puntos para el nivel {level}", {
                        points: (data.nextLevelAt - data.points).toLocaleString(
                          lang.startsWith("es") ? "es-CO" : lang,
                        ),
                        level: String(data.level + 1),
                      })}
                    </p>
                    <IonProgressBar
                      className="pr-level-bar"
                      value={Math.min(1, data.points / data.nextLevelAt)}
                      aria-label={t("Progreso hacia el nivel {level}", {
                        level: String(data.level + 1),
                      })}
                    />
                  </div>
                )}

              {week && (
                <ol className="pr-week" aria-label={t("Tu semana")}>
                  {week.map((dot) => (
                    <li key={dot.iso} className={`pr-week-day is-${dot.state}`}>
                      <span className="pr-week-dot" aria-hidden="true">
                        {dot.state === "done" && <IonIcon icon={checkmark} />}
                      </span>
                      <span className="pr-week-letter" aria-hidden="true">
                        {dot.letter}
                      </span>
                      <span className="wl-sr-only">
                        {weekDayLabel(dot, lang, t)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {ready && streakDays === 0 && !closed && (
                <p className="pr-hero-note">
                  {t("Hoy puede ser el primer día de tu racha.")}
                </p>
              )}
            </div>
          </section>
        )}

        <LegalLine />
      </Scroll>

      {/* Pantalla hija: sin dock de pestañas; Vita vuelve al compositor del pie. */}
      <VitaEntry
        module="protocol"
        companion={{ unavailable: !ready, chest: chestDone,
          minutes: remote?.status.state === "active" ? exerciseMinutes : undefined }}
        summary={{
          day: data.day,
          streakDays: remote?.streak,
          protocolDone: data.protocolDone,
          protocolTotal: total,
          pendingSteps: missing.join(","),
          chestUnlocked,
          closedToday: Boolean(closed),
        }}
      />
    </Screen>
  );
}

/** Tarjeta «Ahora»: una sola acción primaria según el estado del día. */
function FocusCard(props: {
  nextStepId: ProtocolStepId | null;
  closed: boolean;
  chestDone: boolean;
  chestXp: number;
  stepNumber: number;
  total: number;
  stepLabel: string;
  disabled: boolean;
  mood: Mood | null;
  summary: React.ReactNode;
  onMood: (mood: Mood) => void;
  onComplete: (id: ProtocolStepId) => void;
  onModule: (screen: ScreenId) => void;
  showClose: boolean;
  onClose: () => void;
  busy: boolean;
  minutes?: number;
  art?: string;
  manual: boolean;
}) {
  const { t } = useI18n();
  const { nextStepId: id } = props;
  const [whyOpen, setWhyOpen] = useState(false);

  // Día completo o cerrado: cierre con el cofre abierto.
  if (!id) {
    return (
      <section
        className="pr-focus is-complete"
        aria-labelledby="pr-focus-title"
      >
        <img
          src={stepArt("chest", { open: props.chestDone })}
          alt=""
          className="pr-focus-art pr-focus-img"
        />
        <div className="pr-focus-body">
          <p className="pr-eyebrow">
            <CompanionOrb inline />
            {props.closed ? t("Hasta mañana") : t("Cierre del día")}
          </p>
          <h2 id="pr-focus-title" className="pr-focus-title">
            {props.closed ? t("Día cerrado") : t("Día completo")}
          </h2>
          {props.chestXp > 0 && (
            <p className="pr-reward" role="status">
              <IonIcon icon={giftOutline} aria-hidden="true" />
              {t("+{points} puntos del cofre", {
                points: String(props.chestXp),
              })}
            </p>
          )}
          {props.chestDone && (
            <p className="pr-focus-text">
              {t("Cofre abierto hoy. Vuelve mañana.")}
            </p>
          )}
        </div>
        {props.showClose && (
          <IonButton
            expand="block"
            className="pr-primary-btn"
            disabled={props.busy}
            onClick={props.onClose}
          >
            {props.closed ? t("Ver cierre del día") : t("Cerrar el día")}
          </IonButton>
        )}
      </section>
    );
  }

  const meta = STEP_META[id];
  const isChest = id === "chest";
  return (
    <section
      className={`pr-focus is-${id}`}
      aria-labelledby="pr-focus-title"
      aria-current="step"
    >
      <div className="pr-focus-top">
        <div className="pr-focus-body">
          <p className="pr-eyebrow">
            <CompanionOrb inline />
            {isChest
              ? t("Tu recompensa")
              : t("Ahora · Paso {n} de {total}", {
                  n: String(props.stepNumber),
                  total: String(props.total),
                })}
          </p>
          <h2 id="pr-focus-title" className="pr-focus-title">
            {isChest ? t("Tu cofre está listo") : props.stepLabel}
          </h2>
          <p className="pr-focus-text">
            {isChest
              ? t("¡Cuatro pasos listos! Recoge tus puntos.")
              : t(meta.description)}
          </p>
        </div>
        <img
          src={props.art ?? stepArt(id)}
          alt=""
          className="pr-focus-art pr-focus-img"
        />
      </div>

      {props.summary}
      {id === "emotional" ? (
        <MoodPicker
          mood={props.mood}
          disabled={props.disabled}
          idPrefix="pr-focus"
          onPick={props.onMood}
        />
      ) : (
        <IonButton
          expand="block"
          className="pr-primary-btn"
          disabled={isChest ? props.disabled : false}
          onClick={() =>
            meta.module ? props.onModule(meta.module) : props.onComplete(id)
          }
        >
          {stepVerb(id, t, props.minutes)}
          {meta.module && (
            <IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
          )}
        </IonButton>
      )}

      {props.manual && (
        <ManualDone
          question={t(MANUAL_QUESTION[id] ?? "")}
          disabled={props.disabled}
          onConfirm={() => props.onComplete(id)}
        />
      )}

      <StepWhy
        id={id}
        panelId="pr-focus-why"
        open={whyOpen}
        toggle={() => setWhyOpen((value) => !value)}
        focus
      />
    </section>
  );
}

/** «Ya lo hice» con confirmación en línea: nunca es la acción principal. */
function ManualDone({
  question,
  disabled,
  onConfirm,
}: {
  question: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <IonButton
        fill="clear"
        className="pr-link-btn"
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {t("Ya lo hice")}
      </IonButton>
    );
  return (
    <div className="pr-confirm" role="group" aria-label={t("Ya lo hice")}>
      <p>{question}</p>
      <div className="pr-confirm-actions">
        <IonButton
          fill="outline"
          className="pr-secondary-btn"
          disabled={disabled}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {t("Sí, ya lo hice")}
        </IonButton>
        <IonButton
          fill="clear"
          className="pr-link-btn"
          onClick={() => setAsking(false)}
        >
          {t("Cancelar")}
        </IonButton>
      </div>
    </div>
  );
}

function MoodPicker({
  mood,
  disabled,
  idPrefix,
  onPick,
}: {
  mood: Mood | null;
  disabled: boolean;
  idPrefix: string;
  onPick: (mood: Mood) => void;
}) {
  const { t } = useI18n();
  const labelId = `${idPrefix}-moods`;
  return (
    <div className="pr-moods" role="group" aria-labelledby={labelId}>
      <span className="pr-moods-label" id={labelId}>
        {t("¿Cómo te sientes hoy?")}
      </span>
      <div className="pr-mood-row">
        {MOODS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`pr-mood is-${option.id}${mood === option.id ? " is-selected" : ""}`}
            aria-pressed={mood === option.id}
            disabled={disabled}
            onClick={() => onPick(option.id)}
          >
            <MoodFace mood={option.id} />
            {t(option.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Reveal({
  id,
  open,
  children,
}: {
  id: string;
  open: boolean;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = panel.current;
    if (!open || !node) return;
    // Espera a que la fila anterior se cierre antes de medir el espacio libre.
    let active = true;
    const transitions = node.getAnimations().map((item) => item.finished);
    void Promise.allSettled(transitions).then(() => {
      if (!active || node.closest("[inert]")) return;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      node.scrollIntoView({
        block: "nearest",
        behavior: reduced ? "instant" : "smooth",
      });
    });
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <div ref={panel} id={id} className="pr-reveal" inert={!open}>
      <div>{children}</div>
    </div>
  );
}

function StepWhy({
  id,
  panelId,
  open,
  toggle,
  focus,
}: {
  id: ProtocolStepId;
  panelId: string;
  open: boolean;
  toggle: () => void;
  focus?: boolean;
}) {
  const { t } = useI18n();
  const content = PROTOCOL_STEP_CONTENT[id];
  return (
    <>
      <button
        type="button"
        className="pr-why-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        {focus ? t("¿Por qué importa?") : t("Por qué")}
        <IonIcon
          icon={chevronDown}
          className={open ? "is-open" : undefined}
          aria-hidden="true"
        />
      </button>
      <Reveal id={panelId} open={open}>
        <div className="pr-why">
          <p className="pr-why-text">
            <IonIcon icon={informationCircleOutline} aria-hidden="true" />
            {t(content.why)}
          </p>
          <p className="pr-why-tip">
            <IonIcon icon={bulbOutline} aria-hidden="true" />
            {t(content.tip)}
          </p>
        </div>
      </Reveal>
    </>
  );
}

function ProtocolSkeleton({ label }: { label: string }) {
  return (
    <div className="pr-skeleton" role="status" aria-label={label}>
      <div className="pr-skel pr-skel-hero" />
      <div className="pr-skel pr-skel-card" />
    </div>
  );
}

/**
 * Semana (lunes a domingo) con el estado de cada día: completo, parcial, sin
 * registro u hoy. Con cuenta usa el historial del servidor; sin cuenta, el
 * historial local. `null` si no hay ningún dato que mostrar.
 */
function buildWeek(
  lang: string,
  snapshot: {
    today: { localDate: string; steps: object };
    history: { localDate: string; steps: object; closed: boolean }[];
  } | null,
): DayDot[] | null {
  const today = new Date();
  const todayIso = snapshot?.today.localDate ?? localISODate(today);
  const local = snapshot ? null : loadProtocolHistory();
  const byDate = new Map<string, { count: number; closed: boolean }>();
  if (snapshot) {
    for (const entry of snapshot.history) {
      byDate.set(entry.localDate, {
        count: Object.keys(entry.steps).length,
        closed: entry.closed,
      });
    }
  } else if (local) {
    for (const [iso, steps] of Object.entries(local))
      byDate.set(iso, { count: steps.length, closed: false });
  }
  if (!snapshot && byDate.size === 0) return null;
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const letters = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const iso = localISODate(date);
    const entry = byDate.get(iso);
    const state: DayDot["state"] =
      iso === todayIso
        ? "today"
        : entry && (entry.closed || entry.count >= 5)
          ? "done"
          : entry && entry.count > 0
            ? "partial"
            : "none";
    return { iso, letter: letters.format(date).toUpperCase(), state };
  });
}

function weekDayLabel(
  dot: DayDot,
  lang: string,
  t: (key: string, params?: Record<string, string>) => string,
): string {
  const day = weekdayName(dot.iso, lang);
  if (dot.state === "today") return t("{day}: hoy", { day });
  if (dot.state === "done") return t("{day}: día completo", { day });
  if (dot.state === "partial") return t("{day}: algunos pasos", { day });
  return t("{day}: sin registro", { day });
}

function weekdayName(iso: string, lang: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, { weekday: "long" }).format(
    new Date(y, m - 1, d),
  );
}

/** Fecha de hoy: «Viernes 11 de diciembre». */
function todayLabel(lang: string): string {
  const text = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const clean = lang.startsWith("es") ? text.replace(",", "") : text;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Por qué el día es así, en la voz de Vita: primero el motivo del motor
 * (`why[]`), luego la semana de descarga y la racha. Sin datos, una línea
 * general que no promete resultados.
 */
function vitaReason({
  t,
  lang,
  why,
  deload,
  streak,
  remaining,
}: {
  t: (key: string, params?: Record<string, string>) => string;
  lang: string;
  why?: { es: string; en: string }[];
  deload?: boolean;
  streak: number;
  remaining: number;
}): string {
  const first = why?.find((item) => item?.es || item?.en);
  if (first)
    return lang.startsWith("es") ? first.es || first.en : first.en || first.es;
  if (deload) return t("Semana de descarga. Hoy toca bajar el ritmo.");
  if (streak >= 3)
    return t("Llevas {days} días seguidos. Hoy sigues sumando a tu racha.", {
      days: String(streak),
    });
  if (remaining === 1) return t("Te falta 1 paso para abrir tu cofre");
  if (remaining < 4) return t("Elige el siguiente paso a tu ritmo.");
  return t("Empieza por el paso que te resulte más fácil.");
}

/** Línea de Vita con el porqué del día y la entrada al chat con este contexto. */
function VitaLine({
  text,
  onAsk,
  expanded,
}: {
  text: string;
  onAsk: () => void;
  expanded: boolean;
}) {
  const { t } = useI18n();
  return (
    <section className="pr-vita" aria-label={t("Vita")}>
      <img className="pr-vita-pearl" src={pearlSrc} alt="" />
      <div className="pr-vita-copy">
        <p className="pr-vita-text">{text}</p>
        <IonButton
          fill="clear"
          size="small"
          className="pr-vita-ask"
          aria-haspopup="dialog"
          aria-expanded={expanded}
          onClick={onAsk}
        >
          {t("Pregúntale a Vita")}
          <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
        </IonButton>
      </div>
    </section>
  );
}

/** Aviso legal en una línea; el texto completo se despliega en su sitio. */
function LegalLine() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="pr-legal">
      <p>
        {t("Información general de bienestar.")}{" "}
        <button
          type="button"
          className="pr-legal-toggle"
          aria-expanded={open}
          aria-controls="pr-legal-full"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? t("Ocultar aviso") : t("Ver aviso")}
        </button>
      </p>
      <Reveal id="pr-legal-full" open={open}>
        <p>
          {t(
            "Consulta a un profesional de la salud para recibir orientación personal.",
          )}
        </p>
      </Reveal>
    </div>
  );
}

/**
 * Estado del plan del Motor que cambia cómo se lee el día: bloqueado, en
 * pausa, en mantenimiento o sin conexión (día guardado). Sin estado especial,
 * no pinta nada. Los pasos siguen disponibles en todos los casos.
 */
function PlanNotice({ motor }: { motor: ReturnType<typeof useMotorDay> }) {
  const { t } = useI18n();
  const notice =
    motor.kind === "locked"
      ? {
          tone: "locked",
          icon: lockClosedOutline,
          title: t(
            motor.contentReview
              ? CONTENT_REVIEW_NOTICE
              : MOTOR_PLAN_STATE.locked,
          ),
          text: t(
            "Tu equipo lo está revisando. Puedes seguir con los pasos de hoy.",
          ),
        }
      : motor.kind === "ready" && motor.stale
        ? {
            tone: "offline",
            icon: cloudOfflineOutline,
            title: t("Sin conexión"),
            text: t(
              "Ves el último plan guardado. Se actualiza solo al volver la conexión.",
            ),
          }
        : motor.kind === "ready" && motor.day.status.state === "paused"
          ? {
              tone: "paused",
              icon: pauseCircleOutline,
              title: t(MOTOR_PLAN_STATE.paused),
              text: t(
                "Tu equipo pausó el plan por ahora. Tus pasos de hoy siguen sumando.",
              ),
            }
          : motor.kind === "ready" && motor.day.status.state === "maint"
            ? {
                tone: "maint",
                icon: leafOutline,
                title: t(MOTOR_PLAN_STATE.maint),
                text: t("Ahora el plan sostiene lo que ya lograste."),
              }
            : null;
  if (!notice) return null;
  return (
    <div className={`pr-plan-notice is-${notice.tone}`} role="status">
      <IonIcon icon={notice.icon} aria-hidden="true" />
      <p>
        <strong>{notice.title}</strong> {notice.text}
      </p>
    </div>
  );
}
