import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  type RefresherEventDetail,
} from "@ionic/react";
import { motion } from "framer-motion";
import { clipboardOutline, closeOutline, medkit } from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Screen } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { programKeys } from "../../../hooks/queryKeys";
import { light } from "../../../services/haptics";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";
import { recordPilotPlanGenerated } from "../analytics/pilot-analytics";
import { CONTENT_REVIEW_NOTICE, MOTOR_DAY_REFRESH, useMotorDay } from "../calendar/useMotorDay";
import { MOTOR_PLAN_STATE, motorPlanUserId } from "../calendar/motor-plan-api";
import { CompletionCheck } from "../components/CompletionCheck";
import { CAPABILITIES, railCapabilities, withSupplements, type Capability } from "../explore/capabilities";
import { takeReleasedInterests, useExplorePrefs } from "../explore/explore-preferences";
import {
  GENERATION_ARTIFACTS,
  type GenerationInboxItem,
} from "../generation/generation-store";
import type { PaidGeneration } from "../generation/wellness-journey-api";
import { useGeneration } from "../generation/useGeneration";
import { wellnessPrivacyActor } from "../privacy/privacy-consent-store";
import { VitaEntry, useVitaPanel } from "../vita";
import { pickVitaSuggestion } from "../vita/vita-suggestions";
import { buildVitaLive } from "../vita/vita-live";
import { SupplementsSheet } from "../supplements/SupplementsSheet";
import { buildHomeToday } from "./home-today";
import { useHomeNutritionIntake } from "./useHomeNutritionIntake";
import { useHomeEntrance } from "./home-motion";
import { HomeExploreRail } from "./HomeExplore";
import { ExploreSheet } from "../explore/ExploreSheet";
import { HomeDock } from "./HomeDock";
import { HomeForToday } from "./HomeForToday";
import { HomeTodayCard } from "./HomeTodayCard";
import { HomeVitaCloud } from "./HomeVitaCloud";
import { useDismissedVitaSuggestions } from "./vita-cloud-store";
import { useSupplementsToday } from "./useSupplementsToday";
import { useWellnessOverview } from "./useWellnessOverview";
import "./wellness-home.css";
import "./home-v2.css";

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

/** Fecha del día del plan sin depender de UTC ("2026-12-07" → 7 dic local). */
function planDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Cuánto espera el refresco antes de soltar el indicador si nada responde. */
const REFRESH_SETTLE_MS = 700;

/**
 * Inicio v2 (AWA-210): saludo y fecha, nube de Vita, "Tu día", rail Explora y
 * "Para hoy", más el estado de la generación del plan pagado y la bandeja.
 * El compositor de Vita vive en el footer compartido (`PatientLayout`).
 */
export function WellnessHome({
  paidGeneration,
}: {
  paidGeneration?: PaidGeneration;
}) {
  const { user, navigate, openTests, openVoice, openPanic, showToast } = useApp();
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const data = useWellnessOverview(user.nombre);
  const motor = useMotorDay();
  const planOwner = motorPlanUserId();
  const actor = wellnessPrivacyActor(user);
  const vita = useVitaPanel();
  const entrance = useHomeEntrance();
  const [inboxOpen, setInboxOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [supplementsOpen, setSupplementsOpen] = useState(false);
  const openVitaAfterExplore = useRef(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const submissionId = paidGeneration?.job.status === "ready" ? paidGeneration.job.submissionId : undefined;
  const confirmedPlan = motor.kind === "ready" && !motor.stale && motor.day.real === true;
  useEffect(() => {
    if (planOwner && submissionId && confirmedPlan) recordPilotPlanGenerated(planOwner, submissionId);
  }, [planOwner, submissionId, confirmedPlan]);

  const intake = useHomeNutritionIntake(planOwner, motor.kind === "ready" ? motor.day.todayLocalDate : null);
  const today = buildHomeToday({ motor, local: data, rewards: data.rewards, account: planOwner, intake, now });
  const motorStatus =
    motor.kind === "locked"
      ? motor.contentReview ? CONTENT_REVIEW_NOTICE : MOTOR_PLAN_STATE.locked
      : motor.kind === "unlinked"
        ? "Tu cuenta no tiene un plan vinculado."
        : "Día del plan no disponible";

  // ---- Generación del plan pagado y bandeja (sin cambios de comportamiento) ----
  const local = useGeneration(!paidGeneration);
  const artifacts = paidGeneration?.job ?? local.job?.artifacts;
  const failed = GENERATION_ARTIFACTS.filter(
    (id) => artifacts?.[id].status === "failed",
  );
  const isRunning = GENERATION_ARTIFACTS.some((id) => {
    const status = artifacts?.[id].status;
    return status === "pending" || status === "running";
  });
  const isReady = GENERATION_ARTIFACTS.every(
    (id) => artifacts?.[id].status === "ready",
  );
  const jobKey = paidGeneration?.job.generationId ?? local.job?.key;
  const [observedJob, setObservedJob] = useState<string>();
  useEffect(() => {
    if (isRunning && jobKey) setObservedJob(jobKey);
  }, [isRunning, jobKey]);
  const finishedHere = Boolean(jobKey && isReady && observedJob === jobKey);
  const inbox =
    paidGeneration?.job.inbox.items ??
    local.job?.inbox.map((item) => {
      const [title, body] = INBOX_COPY[item.id];
      return { ...item, title: t(title), body: t(body) };
    });
  const inboxStatus = artifacts?.inbox.status;
  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

  // ---- Vita: el aviso más útil que no se descartó hoy ----
  const { dismissed, dismiss } = useDismissedVitaSuggestions(actor, today.date);
  const suggestion = today.status === "loading" ? null : pickVitaSuggestion(today, now, dismissed, (value) => number.format(value));
  const askVita = () => { if (!vita.open()) openVoice(); };
  const live = buildVitaLive({ today, suggestion, now, name: user.nombre?.trim().split(/\s+/)[0],
    t, format: (value) => number.format(value), navigate });

  // ---- Explorar ----
  const explore = useExplorePrefs(actor);
  const supplements = useSupplementsToday();
  const supplementDoses = supplements?.dosesToday ?? null;
  const capabilities = useMemo(
    () => withSupplements(CAPABILITIES, supplementDoses === null ? null : { dosesToday: supplementDoses }),
    [supplementDoses],
  );
  const rail = useMemo(() => railCapabilities(explore.usage, capabilities), [explore.usage, capabilities]);
  const openCapability = (capability: Capability) => {
    if (capability.status !== "available") return;
    explore.recordUse(capability.id);
    setExploreOpen(false);
    if ("screen" in capability.target) navigate(capability.target.screen);
    else if (capability.target.flow === "panic") openPanic();
    else if (capability.target.flow === "supplements") setSupplementsOpen(true);
    else openTests();
  };
  // "Avisar": cuando un build publica el módulo, se dice una sola vez.
  useEffect(() => {
    for (const id of takeReleasedInterests(actor, capabilities)) {
      const capability = capabilities.find((item) => item.id === id);
      if (capability) showToast(t("Vita") + " · " + t("{module} ya está disponible.", { module: t(capability.title) }));
    }
  }, [actor, capabilities, showToast, t]);

  // ---- Pull-to-refresh: recalcula Tu día con las mismas fuentes ----
  const refresh = (event: CustomEvent<RefresherEventDetail>) => {
    light();
    setNow(new Date());
    data.rewards.refresh();
    window.dispatchEvent(new Event(MOTOR_DAY_REFRESH));
    void queryClient.invalidateQueries({ queryKey: programKeys.snapshot });
    window.setTimeout(() => event.detail.complete(), REFRESH_SETTLE_MS);
  };

  const name = user.nombre?.trim().split(/\s+/)[0];
  const dateText = (() => {
    const text = planDate(today.date).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    // "lunes, 7 de diciembre" → "Lunes 7 de diciembre" (Figma).
    const clean = lang === "en" ? text : text.replace(",", "");
    return clean.charAt(0).toLocaleUpperCase(locale) + clean.slice(1);
  })();
  // Orden de la capa "tarjetas": Tu día, generación, rail, Para hoy y progreso.
  const card = (order: number) => entrance.card(order);

  const generationCard: ReactNode = artifacts && (isRunning || finishedHere || failed.length > 0) && (
    <motion.section className="wh-card hm2-generation" aria-label={t("Preparación del plan")} {...card(1)}>
      {(isRunning || finishedHere) && (
        <>
          <div className="wh-card-head">
            <h2>
              {finishedHere
                ? t("Tu plan y tu bandeja están listos")
                : t("Estamos preparando tu plan")}
            </h2>
          </div>
          <IonList lines="none" className="wh-generation-list" aria-label={t("Progreso de la generación")}>
            {GENERATION_ARTIFACTS.map((id) => {
              const artifact = artifacts[id];
              const progress = "progress" in artifact ? artifact.progress : undefined;
              const ready = artifact.status === "ready";
              const error = artifact.status === "failed";
              const label = t(ARTIFACT_LABEL[id]);
              return (
                <IonItem key={id}>
                  <div className="wh-generation-row" data-stage={artifact.status}>
                    <div className="wh-generation-label">
                      <span>{label}</span>
                      <span className="wm-stage-status">
                        {ready && <CompletionCheck animate={observedJob === jobKey} />}
                        {error
                          ? t("Falló")
                          : ready
                            ? t("Listo")
                            : progress === undefined
                              ? t("En preparación")
                              : t("{percent}%", { percent: number.format(progress) })}
                      </span>
                    </div>
                    <IonProgressBar
                      color={error ? "danger" : "primary"}
                      type={progress === undefined && !ready && !error ? "indeterminate" : "determinate"}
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
      {failed.length > 0 && (
        <>
          <div className="wh-generation-error" role="alert">
            {failed.map((id) => <p key={id}>{t(ARTIFACT_ERROR[id])}</p>)}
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
    </motion.section>
  );

  const showOnboarding = today.status === "none";

  return (
    <Screen hideNav className="wh-screen hm2-screen">
      <IonContent className="hm2-content" scrollY>
        <IonRefresher slot="fixed" onIonRefresh={refresh} disabled={showOnboarding}>
          <IonRefresherContent />
        </IonRefresher>
        <div className="hm2-inner">
          <header className="hm2-header">
            {/* Figma: solo SOS arriba. Menú, bandeja y avisos siguen en "Ver todo" y Perfil. */}
            <div className="hm2-toolbar">
              <IonButton className="hm2-sos" data-sos-access onClick={openPanic} aria-label={t("Abrir SOS de emergencia")}>
                <IonIcon slot="start" icon={medkit} aria-hidden="true" />
                SOS
              </IonButton>
            </div>
            <motion.div className="hm2-greeting" {...entrance.greeting}>
              <h1>{name ? t("Hola, {name}", { name }) : t("Hola")}</h1>
              <p>
                {today.day !== null
                  ? t("{date} · Día {day}", { date: dateText, day: number.format(today.day) })
                  : dateText}
              </p>
            </motion.div>
          </header>

          <HomeVitaCloud
            suggestion={suggestion}
            loading={today.status === "loading"}
            expanded={vita.expanded}
            onOpen={askVita}
            onDismiss={suggestion && suggestion.id !== "ask" ? () => dismiss(suggestion.id) : undefined}
            delay={entrance.cloudDelay}
          />

          <div className="wh-generation-status" aria-live="polite" aria-atomic="true">
            {isReady && t("Tu plan y tu bandeja están listos")}
          </div>

          {showOnboarding ? (
            <motion.section className="hm2-onboarding" aria-labelledby="hm2-onboarding-title" {...card(0)}>
              <h2 id="hm2-onboarding-title">{t("Empecemos tu plan")}</h2>
              <p>
                {motor.kind === "unlinked"
                  ? t("Tu cuenta aún no tiene un plan vinculado. Cuando esté activo, verás aquí tu día: pasos, agua y comidas.")
                  : t("Define tu objetivo y preparamos tu plan de 365 días. Después verás aquí tu día: pasos, agua y comidas.")}
              </p>
              {motor.kind === "unlinked" ? (
                <IonButton shape="round" className="hm2-primary" onClick={openTests}>
                  <IonIcon slot="start" icon={clipboardOutline} aria-hidden="true" />
                  {t("Continuar cuestionarios")}
                </IonButton>
              ) : (
                <IonButton shape="round" className="hm2-primary" onClick={() => navigate("wellness-goal")}>
                  {t("Definir mi objetivo")}
                </IonButton>
              )}
            </motion.section>
          ) : (
            <motion.div {...card(0)}>
              <HomeTodayCard
                today={today}
                stepsUnavailable={today.status === "ready" && !today.steps && data.rewards.unavailable}
                statusMessage={today.status === "unavailable" ? t(motorStatus) : undefined}
                onOpen={() => navigate("protocol")}
                onRetry={() => window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))}
              />
            </motion.div>
          )}

          {generationCard}

          <HomeExploreRail
            items={rail}
            notify={explore.notify}
            onOpen={openCapability}
            onToggleNotify={explore.toggleNotify}
            onSeeAll={() => setExploreOpen(true)}
            cardMotion={(index) => card(2 + index)}
          />

          <HomeForToday
            notify={explore.notify}
            exerciseMinutes={motor.kind === "ready" && motor.day.status.state !== "paused" && motor.day.exercise && motor.day.exercise.minutes > 0
              ? motor.day.exercise.minutes : null}
            onOpen={openCapability}
            onToggleNotify={explore.toggleNotify}
            cardMotion={(index) => card(4 + index)}
          />

        </div>
      </IonContent>

      <IonModal isOpen={inboxOpen} onDidDismiss={() => setInboxOpen(false)} className="wh-detail-modal">
        <div className="wh-modal-content">
          <IonButton fill="clear" className="wh-modal-close" onClick={() => setInboxOpen(false)} aria-label={t("Cerrar")}>
            <IonIcon icon={closeOutline} />
          </IonButton>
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
                        <time dateTime={item.createdAt}>{formatDateForDisplay(date)}</time>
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
            <section className="wh-card wh-batteries" aria-labelledby="wh-batteries-title">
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
                {t("Complétalos a tu ritmo para personalizar mejor tu plan. No bloquean tu día.")}
              </p>
              <div className="wh-progress" aria-hidden="true">
                <i style={{ width: `${(data.batteriesCompleted / data.batteriesTotal) * 100}%` }} />
              </div>
              <IonButton fill="outline" expand="block" className="wh-secondary" onClick={() => { setInboxOpen(false); openTests(); }}>
                <IonIcon slot="start" icon={clipboardOutline} aria-hidden="true" />
                {t("Continuar cuestionarios")}
              </IonButton>
            </section>
          )}
        </div>
      </IonModal>

      <SupplementsSheet
        isOpen={supplementsOpen}
        onDismiss={() => setSupplementsOpen(false)}
        onPanic={() => { setSupplementsOpen(false); openPanic(); }}
      />
      <ExploreSheet
        items={capabilities}
        usage={explore.usage}
        isOpen={exploreOpen}
        onDismiss={() => setExploreOpen(false)}
        onDidDismiss={() => {
          if (!openVitaAfterExplore.current) return;
          openVitaAfterExplore.current = false;
          askVita();
        }}
        onInbox={() => { setExploreOpen(false); setInboxOpen(true); }}
        onNotifications={() => { setExploreOpen(false); navigate("wellness-notifications"); }}
        notify={explore.notify}
        onOpen={openCapability}
        onToggleNotify={explore.toggleNotify}
        onPanic={() => { setExploreOpen(false); openPanic(); }}
        onAskVita={() => { openVitaAfterExplore.current = true; setExploreOpen(false); }}
      />

      <HomeDock vitaExpanded={vita.expanded} onVita={askVita} />
      <VitaEntry
        module="home"
        docked={false}
        composer={false}
        live={live}
        explore={{
          open: () => setExploreOpen(true),
          notices: explore.releases.flatMap((id) => {
            const capability = capabilities.find((item) => item.id === id && item.status === "available");
            return capability ? [{
              id,
              text: t("{module} ya está disponible.", { module: t(capability.title) }),
              dismiss: () => explore.dismissRelease(id),
            }] : [];
          }),
        }}
        summary={{
          ...(today.day !== null ? { day: today.day, totalDays: data.totalDays } : {}),
          adherencePct: today.adherencePct,
          streakDays: today.streak,
          level: today.level,
          ...(today.steps ? { protocolDone: today.steps.value, protocolTotal: today.steps.goal } : {}),
        }}
      />
    </Screen>
  );
}
