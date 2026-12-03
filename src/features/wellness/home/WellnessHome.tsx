import { GOAL_LABEL, useWellnessOverview } from "./useWellnessOverview";
import { CompletionCheck } from "../components/CompletionCheck";
import { checkinOwner } from "../checkin/checkin-store";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { IonButton, IonIcon, IonItem, IonLabel, IonList, IonProgressBar } from "@ionic/react";
import { barbellOutline, calendarOutline, checkmark, clipboardOutline, flashOutline, flameOutline, headsetOutline, restaurantOutline } from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay, formatLocalizedDate, toLocalISODate } from "../../../utils/dates";
import { GENERATION_ARTIFACTS, type GenerationInboxItem } from "../generation/generation-store";
import type { PaidGeneration } from "../generation/wellness-journey-api";
import { MOTOR_PLAN_STATE } from "../calendar/motor-plan-api";
import { CONTENT_REVIEW_NOTICE, useMotorDay } from "../calendar/useMotorDay";
import { useGeneration } from "../generation/useGeneration";
import { WellnessFrame, WellnessPreview } from "./WellnessFrame";
import "./wellness-home.css";
import { VitaEntry } from "../vita";
import { WellnessQuickAccess } from "./WellnessQuickAccess";

const ARTIFACT_LABEL = {
  exercise: "Ejercicio",
  nutrition: "Nutrición",
  inbox: "Bandeja",
} as const;

const ARTIFACT_ERROR = {
  exercise: "No pudimos preparar tu plan de ejercicio",
  nutrition: "No pudimos preparar tu plan de nutrición",
  inbox: "No pudimos preparar tu bandeja",
} as const;

const INBOX_COPY = {
  welcome: [
    "Te damos la bienvenida",
    "Aquí recibirás novedades sobre tu plan de bienestar.",
  ],
  exercise: [
    "Tu plan de ejercicio está listo",
    "Abre Ejercicio para ver tu primera sesión.",
  ],
  nutrition: [
    "Tu plan de nutrición está listo",
    "Abre Nutrición para consultar tus comidas.",
  ],
  questionnaires: [
    "Tus cuestionarios",
    "Puedes completarlos a tu ritmo desde Inicio.",
  ],
} as const satisfies Record<
  GenerationInboxItem["id"],
  readonly [string, string]
>;

// Keep only the most recent Home visit so returning from a task can show its delta.
let lastHomeProgress: { scope: string; percent: number } | undefined;

export function WellnessHome({ paidGeneration }: { paidGeneration?: PaidGeneration }) {
  const { user, navigate, openTests } = useApp();
  const { t, lang } = useI18n();
  const data = useWellnessOverview(user.nombre);
  const motor = useMotorDay();
  const syncedDay = motor.kind === "ready" ? motor.day : undefined;
  const planDay = motor.kind === "ready" ? motor.day.today : motor.kind === "legacy" ? data.day : null;
  // La racha autoritativa es la del Motor 365 (/people/me/plan). El snapshot de
  // protocol-rewards puede ir por detrás y mostraba 0 con una racha real de 30 (AWA-187).
  const streak = motor.kind === "ready"
    ? motor.day.streak
    : data.rewards.account ? data.rewards.snapshot?.streak ?? null : data.streakDays;
  const motorLabel = motor.kind === "ready" ? MOTOR_PLAN_STATE[motor.day.status.state]
    : motor.kind === "locked" ? motor.contentReview ? CONTENT_REVIEW_NOTICE : MOTOR_PLAN_STATE.locked
      : motor.kind === "loading" ? "Consultando el plan…"
        : motor.kind === "unlinked" ? "Tu cuenta no tiene un plan vinculado." : "Día del plan no disponible";
  const [podcastOpen, setPodcastOpen] = useState(false);
  const local = useGeneration(!paidGeneration);
  const artifacts = paidGeneration?.job ?? local.job?.artifacts;
  const failed = GENERATION_ARTIFACTS.filter((id) => artifacts?.[id].status === "failed");
  const isRunning = GENERATION_ARTIFACTS.some((id) => {
    const status = artifacts?.[id].status;
    return status === "pending" || status === "running";
  });
  const isReady = GENERATION_ARTIFACTS.every((id) => artifacts?.[id].status === "ready");
  const jobKey = paidGeneration?.job.generationId ?? local.job?.key;
  const [observedJob, setObservedJob] = useState<string>();
  useEffect(() => { if (isRunning && jobKey) setObservedJob(jobKey); }, [isRunning, jobKey]);
  const finishedHere = Boolean(jobKey && isReady && observedJob === jobKey);
  const inbox = paidGeneration?.job.inbox.items ?? local.job?.inbox.map((item) => {
    const [title, body] = INBOX_COPY[item.id];
    return { ...item, title: t(title), body: t(body) };
  });
  const inboxStatus = artifacts?.inbox.status;
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-ES", {
    maximumFractionDigits: 0,
  });

  const percent = Math.round(data.protocolDone / data.protocol.length * 100);
  const ring = useRef<HTMLSpanElement>(null);
  const scope = JSON.stringify([data.rewards.account ?? checkinOwner(user), syncedDay?.todayLocalDate ?? toLocalISODate()]);
  const progressReady = !data.rewards.account || Boolean(data.rewards.snapshot);
  useLayoutEffect(() => {
    if (!progressReady) return;
    const previous = lastHomeProgress;
    lastHomeProgress = { scope, percent };
    if (previous?.scope !== scope || previous.percent === percent ||
        !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) return;
    const sweep = ring.current?.animate?.([
      { "--wh-completion": `${previous.percent}%` }, { "--wh-completion": `${percent}%` },
    ], { duration: 620, easing: "cubic-bezier(.22,.8,.28,1)" });
    // Leaving Home mid-sweep rejects the Web Animations completion promise.
    void sweep?.finished.catch(() => {});
    return () => sweep?.cancel();
  }, [progressReady, scope, percent]);
  const tasks = [
    { id: "podcast", title: "Pódcast del día", subtitle: "Hábitos que transforman", icon: headsetOutline, done: false, action: () => setPodcastOpen(true) },
    { id: "exercise", title: "Ejercicio", subtitle: "Tu rutina de hoy", icon: barbellOutline, done: data.protocol.find(s => s.id === "exercise")!.done, action: () => navigate("wellness-exercise") },
    { id: "diet", title: "Nutrición", subtitle: "Registra tus comidas de hoy", icon: restaurantOutline, done: data.protocol.find(s => s.id === "diet")!.done, action: () => navigate("wellness-diet") },
  ];
  return (
    <WellnessFrame homeComposer={<VitaEntry
      module="home"
      docked={false}
      homeComposer
      summary={{
        day: data.day,
        totalDays: data.totalDays,
        adherencePct: data.adherencePct,
        streakDays: streak ?? data.streakDays,
        level: data.level,
        protocolDone: data.protocolDone,
        protocolTotal: data.protocol.length,
      }}
    />} inbox={<>{/* Se conserva la bandeja y sus estados de generación. */}
        <section className="wh-card wh-inbox" aria-labelledby="wh-inbox-title">
          <div className="wh-card-head">
            <h2 id="wh-inbox-title">{t("Bandeja")}</h2>
          </div>
          {inboxStatus === "pending" || inboxStatus === "running" ? (
            <p className="wh-body">{t("Preparando tu bandeja")}</p>
          ) : inboxStatus === "failed" ? (
            <p className="wh-body">{t("No pudimos preparar tu bandeja")}</p>
          ) : inbox?.length ? (
            <IonList lines="full" className="wh-generation-list">
              {inbox.map((item) => {
                const date = toLocalISODate(new Date(item.createdAt));
                return (
                  <IonItem key={item.id}>
                    <IonLabel className="ion-text-wrap">
                      <h3>{item.title}</h3>
                      <p>{item.body}</p>
                      <time dateTime={item.createdAt}>
                        {formatDateForDisplay(date)}
                      </time>
                    </IonLabel>
                  </IonItem>
                );
              })}
            </IonList>
          ) : (
            <p className="wh-body">{t("No tienes mensajes nuevos")}</p>
          )}
        </section>

        {data.batteriesCompleted < data.batteriesTotal && (
          <section
            className="wh-card wh-batteries"
            aria-labelledby="wh-batteries-title"
          >
            <div className="wh-card-head">
              <h2 id="wh-batteries-title">{t("Cuestionarios de bienestar")}</h2>
              <span className="wh-counter">
                {t("{done} de {total}", {
                  done: String(data.batteriesCompleted),
                  total: String(data.batteriesTotal),
                })}
              </span>
            </div>
            <p className="wh-body">
              {t(
                "Complétalos a tu ritmo para personalizar mejor tu plan. No bloquean tu día.",
              )}
            </p>
            <div className="wh-progress" aria-hidden="true">
              <i
                style={{
                  width: `${(data.batteriesCompleted / data.batteriesTotal) * 100}%`,
                }}
              />
            </div>
            <IonButton
              fill="outline"
              expand="block"
              className="wh-secondary"
              onClick={openTests}
            >
              <IonIcon
                slot="start"
                icon={clipboardOutline}
                aria-hidden="true"
              />
              {t("Continuar cuestionarios")}
            </IonButton>
          </section>
        )}

    </>}>
      <WellnessQuickAccess />
      <div className="wh-home-overview">
        <section className="wh-daily" aria-labelledby="wh-protocol-title">
          <h2 id="wh-protocol-title">{t("Protocolo de hoy")}</h2>
          <IonButton fill="clear" className="wh-ring-button" onClick={() => navigate("wellness-plan")} aria-label={t("Ver mi plan de bienestar")}>
            <span ref={ring} className="wh-ring" style={{ "--wh-completion": `${percent}%` } as CSSProperties}>
              <span className="wh-ring-copy"><span>{t("Progreso del día")}</span><strong>{percent}%</strong>
                <span className="wh-ring-count"><IonIcon icon={checkmark} aria-hidden="true" />{t("{done} de {total}", { done: String(data.protocolDone), total: String(data.protocol.length) })}</span>
              </span>
            </span>
          </IonButton>
        </section>
        <section className="wh-home-stats" aria-labelledby="wh-home-stats-title">
          <h2 id="wh-home-stats-title">{t("Tu progreso")}</h2>
          <div className="wh-stats">
            <div className="wh-stat-day"><IonIcon icon={calendarOutline} aria-hidden="true" /><div>
              <strong className="wh-day">{planDay === null ? t(motorLabel) : t("Día {day} de {total}", { day: String(planDay), total: String(data.totalDays) })}</strong>
              <span>{motor.kind === "ready" ? t(motorLabel) : motor.kind === "legacy" ? `${t("Objetivo")}: ${t(GOAL_LABEL[data.plan.goal])}` : null}</span>
              {syncedDay && <time dateTime={syncedDay.todayLocalDate}>{formatLocalizedDate(syncedDay.todayLocalDate, lang)}</time>}
            </div></div>
            <div><IonIcon icon={flameOutline} aria-hidden="true" /><div>
              <strong>{data.rewards.account && !data.rewards.snapshot ? "—" : `${number.format(data.points)} XP`}</strong>
              {data.rewards.snapshot ? <span>{t("Nivel {level} · {name}", {
                level: String(data.rewards.snapshot.level), name: t(data.rewards.snapshot.levelName),
              })}</span> : <span>{t("Acumulados")}</span>}
            </div></div>
            <div><IonIcon icon={flashOutline} aria-hidden="true" /><div><strong>{streak === null ? "—" : t("{count} días", { count: String(streak) })}</strong><span>{t("Racha")}</span></div></div>
          </div>
        </section>
      </div>
      {syncedDay?.syncedAt && syncedDay.engine_ver && syncedDay.params_version !== undefined && (
        <div className="wh-body" aria-label={t("Sincronización del Motor 365")}>
          <p><time dateTime={syncedDay.syncedAt}>{t("Última sincronización: {time}", {
            time: new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" }).format(new Date(syncedDay.syncedAt)),
          })}</time></p>
          <p>{t("Motor {engine} · Parámetros {params}", {
            engine: syncedDay.engine_ver, params: number.format(syncedDay.params_version),
          })}</p>
          {motor.kind === "ready" && motor.stale && <p role="status">{t("No se pudo actualizar el plan.")}</p>}
        </div>
      )}
      {syncedDay?.why && syncedDay.why.length > 0 && (
        <section className="wh-card" aria-labelledby="wh-adjustments-title">
          <div className="wh-card-head"><h2 id="wh-adjustments-title">{t("Por qué cambió tu plan")}</h2></div>
          <ul className="wh-body wh-adjustments">
            {syncedDay.why.map((reason) => <li key={reason.en}>{lang === "en" ? reason.en : reason.es}</li>)}
          </ul>
        </section>
      )}
      <section className="wh-task-list" aria-labelledby="wh-home-activities-title">
        <h2 id="wh-home-activities-title">{t("Actividades del día")}</h2>
        {tasks.map(task => <IonButton key={task.id} fill="clear" className="wh-task" onClick={task.action}>
          <IonIcon className="wh-task-icon" icon={task.icon} aria-hidden="true" />
          <span className="wh-task-content"><span className="wh-task-heading"><strong>{t(task.title)}</strong><span className="wh-task-status">{t(task.id === "podcast" ? "Próximamente" : task.done ? "Completado" : "Incompleto")}</span></span>
            <span className="wh-task-subtitle">{t(task.subtitle)}</span>
            <span className="wh-task-progress"><IonProgressBar value={task.done ? 1 : 0} aria-label={t(task.title)} /><span>{task.id === "podcast" ? "—" : task.done ? "100%" : "0%"}</span></span>
          </span>
        </IonButton>)}
      </section>
      <section className="wh-card" aria-labelledby="wh-year-title">
        <div className="wh-card-head">
          <h2 id="wh-year-title">{t("Año 365")}</h2>
        </div>
        <p className="wh-body">{t("Tu calendario, resumen mensual y curvas")}</p>
        <IonButton
          expand="block"
          fill="outline"
          className="wh-secondary"
          onClick={() => navigate("wellness-year")}
        >
          <IonIcon slot="start" icon={calendarOutline} aria-hidden="true" />
          {t("Abrir Año 365")}
        </IonButton>
      </section>
        <div
          className="wh-generation-status"
          aria-live="polite"
          aria-atomic="true"
        >
          {isReady && t("Tu plan y tu bandeja están listos")}
        </div>
        {artifacts && (isRunning || finishedHere || failed.length > 0) && (
          <section className="wh-card" aria-label={t("Preparación del plan")}>
            {(isRunning || finishedHere) && (
              <>
                <div className="wh-card-head">
                  <h2>{finishedHere ? t("Tu plan y tu bandeja están listos") : t("Estamos preparando tu plan")}</h2>
                </div>
                <IonList
                  lines="none"
                  className="wh-generation-list"
                  aria-label={t("Progreso de la generación")}
                >
                  {GENERATION_ARTIFACTS.map((id) => {
                    const artifact = artifacts[id];
                    const progress = "progress" in artifact ? artifact.progress : undefined;
                    const ready = artifact.status === "ready";
                    const failed = artifact.status === "failed";
                    const label = t(ARTIFACT_LABEL[id]);
                    return (
                      <IonItem key={id}>
                        <div className="wh-generation-row" data-stage={artifact.status}>
                          <div className="wh-generation-label">
                            <span>{label}</span>
                            <span className="wm-stage-status">
                              {ready && <CompletionCheck animate={observedJob === jobKey} />}
                              {failed ? t("Falló") : ready ? t("Listo") : progress === undefined
                                ? t("En preparación")
                                : t("{percent}%", { percent: number.format(progress) })}
                            </span>
                          </div>
                          <IonProgressBar
                            color={
                              artifact.status === "failed"
                                ? "danger"
                                : "primary"
                            }
                            type={progress === undefined && !ready && !failed ? "indeterminate" : "determinate"}
                            value={ready ? 1 : (progress ?? 0) / 100}
                            aria-label={label}
                          />
                        </div>
                      </IonItem>
                    );
                  })}
                </IonList>
              </>
            )}
            {finishedHere && <IonButton className="wm-reveal" expand="block" onClick={() => navigate("wellness-plan")}>{t("Ver mi plan de bienestar")}</IonButton>}
            {failed.length > 0 && (
              <>
                <div className="wh-generation-error" role="alert">
                  {failed.map((id) => (
                    <p key={id}>{t(ARTIFACT_ERROR[id])}</p>
                  ))}
                </div>
                <p className="wh-body">{t("Tus respuestas están guardadas")}</p>
                <IonButton
                  fill="outline"
                  expand="block"
                  className="wh-secondary"
                  disabled={isRunning || paidGeneration?.retrying}
                  onClick={paidGeneration?.retry ?? local.retry}
                >
                  {t("Reintentar")}
                </IonButton>
                {paidGeneration?.retryError && <p role="alert">{t("No pudimos reintentar la generación.")}</p>}
              </>
            )}
          </section>
        )}


      <WellnessPreview title="Pódcast del día" open={podcastOpen} onClose={() => setPodcastOpen(false)} icon={headsetOutline} />
    </WellnessFrame>
  );
}
