import { useAssessmentProgress } from "./useAssessmentProgress";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { HomeSectionTitle } from "./HomeSectionTitle";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  type RefresherEventDetail,
} from "@ionic/react";
import { motion } from "framer-motion";
import { clipboardOutline, grid, mailOutline } from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
import supplementsArt from "../../../assets/quick-access/quick-supplements.webp";
import mealArt from "../../../assets/quick-access/quick-meal.webp";
import symptomsArt from "../../../assets/quick-access/quick-symptoms.webp";
import emergencyArt from "../../../assets/quick-access/quick-emergency.webp";
import weightArt from "../../../assets/quick-access/quick-weight.webp";
import { Screen } from "../../../components/Screen";
import { NotificationsModal } from "../../../components/notifications/NotificationsModal";
import { useApp } from "../../../context/AppContext";
import type { Screen as AppScreen } from "../../../types";
import { useI18n } from "../../../i18n/I18nContext";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { setCloseDayFocus, type CloseDayFocus } from "../checkin/close-day-focus";
import { programKeys } from "../../../hooks/queryKeys";
import { light } from "../../../services/haptics";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";
import { contactFromProfile } from "../../../utils/emergencyContacts";
import { setVitaVoiceOrigin } from "../../../services/chat/vita-origin";
import { writeNutritionTab } from "../nutrition/nutrition-tab";
import { recordPilotPlanGenerated } from "../analytics/pilot-analytics";
import { CONTENT_REVIEW_NOTICE, MOTOR_DAY_REFRESH, useMotorDay } from "../calendar/useMotorDay";
import { MOTOR_PLAN_STATE, motorPlanUserId } from "../calendar/motor-plan-api";
import { CompletionCheck } from "../components/CompletionCheck";
import { CAPABILITIES, railCapabilities, withCommunity, withSupplements, type Capability } from "../explore/capabilities";
import { takeReleasedInterests, useExplorePrefs } from "../explore/explore-preferences";
import {
  GENERATION_ARTIFACTS,
  type GenerationInboxItem,
} from "../generation/generation-store";
import type { PaidGeneration } from "../generation/wellness-journey-api";
import { useGeneration } from "../generation/useGeneration";
import { wellnessPrivacyActor } from "../privacy/privacy-consent-store";
import { VitaEntry, useVitaPanel } from "../vita";
import { useVitaCallLabel } from "../vita/call-label";
import { buildVitaModuleContext } from "../vita/context";
import { pickVitaSuggestion } from "../vita/vita-suggestions";
import { buildVitaLive } from "../vita/vita-live";
import { buildHomeToday } from "./home-today";
import { useHomeNutritionIntake } from "./useHomeNutritionIntake";
import { useHomeVitaIntro } from "./useHomeVitaIntro";
import { useHomeEntrance } from "./home-motion";
import { HomeExploreRail } from "./HomeExplore";
import { ExploreSheet } from "../explore/ExploreSheet";
import { HomeQuickActions, type QuickAction } from "./HomeQuickActions";
import { HomeCompass, HomeCompassShortcuts } from "./HomeCompass";
import { homeCompassAction, useCompassVisibility } from "./home-compass";
import { isContactComplete } from "./home-emergency-contact";
import { useHomeBodyWeight } from "./useHomeBodyWeight";
import { useInScrollView } from "./useInScrollView";
import { HomeTodayCard } from "./HomeTodayCard";
import { HomeToolbarStats, NotificationsBell } from "./HomeStatusStrip";
import { HomeCommunitySection } from "./HomeCommunitySection";
import { useHomeCommunityHighlight } from "./useHomeCommunityHighlight";
import { useHomeCommunityEvents, type HomeCommunityEvent } from "./useHomeCommunityEvents";
import { setCommunityClubEventsHint, setCommunityPostHint } from "../../../utils/community-home-hint";
import { HomeVitaCloud } from "./HomeVitaCloud";
import { HomeShortcuts } from "./HomeShortcuts";
import { HomeRemaining, HomeRemainingTrigger } from "./HomeRemaining";
import { remainingHomeActions } from "./home-remaining-actions";
import { useDismissedVitaSuggestions } from "./vita-cloud-store";
import { useSupplementsToday } from "./useSupplementsToday";
import { GOAL_LABEL, useWellnessOverview } from "./useWellnessOverview";
import { verifiedPlanGoal } from "./home-plan-goal";
import "./wellness-home.css";
import "./home-v2.css";
import "./home-vita-presence.css";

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
 * Inicio Perla Viva: saludo junto a Vita, compositor en el contenido,
 * accesos inmediatos y estado real del plan.
 */
export function WellnessHome({
  paidGeneration,
}: {
  paidGeneration?: PaidGeneration;
}) {
  const { user, screen, navigate, openTests, openVoice, openPanic, showToast, voiceOpen, voiceMinimized, panicOpen, vitaWelcomePending } = useApp();
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const data = useWellnessOverview(user.nombre);
  const motor = useMotorDay();
  const planOwner = motorPlanUserId();
  const actor = wellnessPrivacyActor(user);
  const vita = useVitaPanel();
  const callLabel = useVitaCallLabel();
  const entrance = useHomeEntrance();
  const [inboxOpen, setInboxOpen] = useState(false);
  const assessments = useAssessmentProgress(planOwner, data, inboxOpen);
  const { batteriesCompleted = 0, batteriesTotal = 0 } = assessments.counts ?? {};
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [compassOpen, setCompassOpen] = useState(false);
  const [remainingOpen, setRemainingOpen] = useState(false);
  const afterExplore = useRef<(() => void) | null>(null);
  const afterShortcuts = useRef<(() => void) | null>(null);
  const afterCompass = useRef<AppScreen | null>(null);
  const afterRemaining = useRef<(() => void) | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [highlightRefresh, setHighlightRefresh] = useState(0);
  const communityPost = useHomeCommunityHighlight(planOwner, highlightRefresh);
  const communityEvents = useHomeCommunityEvents(planOwner, highlightRefresh);
  const contentRef = useRef<HTMLIonContentElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const headInView = useInScrollView(contentRef, headRef);
  const planRef = useRef<HTMLDivElement>(null);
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
  const planLocked = motor.kind === "locked";
  useEffect(() => {
    if (planOwner && submissionId && confirmedPlan) recordPilotPlanGenerated(planOwner, submissionId);
  }, [planOwner, submissionId, confirmedPlan]);
  // Inicio puede haber leído el Motor antes de que el trabajo publicara el plan.
  useEffect(() => {
    if (!planOwner || !submissionId || confirmedPlan || planLocked) return;
    const refreshPlan = () => {
      if (motorPlanUserId() === planOwner) window.dispatchEvent(new Event(MOTOR_DAY_REFRESH));
    };
    refreshPlan();
    const retries = [2500, 6500].map((delay) => window.setTimeout(refreshPlan, delay));
    return () => retries.forEach((id) => window.clearTimeout(id));
  }, [confirmedPlan, planLocked, planOwner, submissionId]);

  const intake = useHomeNutritionIntake(planOwner, motor.kind === "ready" ? motor.day.todayLocalDate : null);
  const today = buildHomeToday({ motor, local: data, rewards: data.rewards, account: planOwner, intake, now });
  const compassAction = homeCompassAction(today, motor, planOwner);
  const compassVisible = useCompassVisibility(contentRef, planRef, today.status === "ready");
  const exerciseMinutes = motor.kind === "ready" && !today.paused && motor.day.exercise && motor.day.exercise.minutes > 0
    ? motor.day.exercise.minutes : null;
  const pendingCount = remainingHomeActions(today)?.pending.length ?? null;
  const verifiedGoal = verifiedPlanGoal(data, motor, planOwner);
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
  const [acknowledgedJob, setAcknowledgedJob] = useState<string>();
  useEffect(() => {
    if (isRunning && jobKey) setObservedJob(jobKey);
  }, [isRunning, jobKey]);
  const syncingPaidPlan = Boolean(submissionId && planOwner && !confirmedPlan && !planLocked);
  const finishedHere = Boolean(jobKey && isReady && !syncingPaidPlan && observedJob === jobKey && acknowledgedJob !== jobKey);
  useEffect(() => {
    if (!finishedHere || !jobKey) return;
    const timeout = window.setTimeout(() => setAcknowledgedJob(jobKey), 4500);
    return () => window.clearTimeout(timeout);
  }, [finishedHere, jobKey]);
  // Excluir únicamente el mensaje de ejemplo recibido con planes de demostración.
  const inbox =
    paidGeneration?.job.inbox.items.filter(({ body }) =>
      !/^(?:los planes de demostración ya están listos|(?:your |the )?demo plans are ready)[.!]?$/i.test(body.trim())
    ) ??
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
  const introText = t("Soy Vita, tu agente de salud con IA. ¿En qué te ayudo hoy?");
  const vitaSummary = {
    ...(today.day !== null ? { day: today.day, totalDays: data.totalDays } : {}),
    adherencePct: today.adherencePct,
    streakDays: today.streak,
    level: today.level,
    ...(today.steps ? { protocolDone: today.steps.value, protocolTotal: today.steps.goal } : {}),
  };
  const startHomeVoice = () => {
    setVitaVoiceOrigin(buildVitaModuleContext("home", vitaSummary));
    openVoice();
  };
  const overlayOpen = Boolean(inboxOpen || notificationsOpen || exploreOpen || shortcutsOpen || remainingOpen || compassOpen
    || vita.expanded || voiceOpen || panicOpen || vitaWelcomePending);
  const showVoiceIntro = useHomeVitaIntro(planOwner, lang, overlayOpen, startHomeVoice);
  const askVita = () => {
    if (voiceOpen && voiceMinimized) openVoice();
    else if (!vita.open()) startHomeVoice();
  };
  const openNutritionToday = useCallback(() => {
    writeNutritionTab("hoy");
    navigate("wellness-diet");
  }, [navigate]);
  const openCloseDay = useCallback((focus: CloseDayFocus) => {
    setCloseDayFocus(focus);
    navigate("wellness-checkin");
  }, [navigate]);
  const openProtocolStep = (screen: AppScreen) => (screen === "wellness-diet" ? openNutritionToday() : navigate(screen));
  // Racha: la del plan (`plan.streak`), nunca la de protocol-rewards (AWA-187).
  const streak = today.status === "ready" ? today.streak : null;
  // Puntos: solo el saldo confirmado por el servidor para esta cuenta; sin él no se pinta un 0.
  const rewardsSnapshot = planOwner && data.rewards.account === planOwner && !data.rewards.unavailable
    ? data.rewards.snapshot : undefined;
  const points = typeof rewardsSnapshot?.balance === "number" && Number.isFinite(rewardsSnapshot.balance)
    ? rewardsSnapshot.balance : null;
  // Solo viaja el id: Comunidad trae el detalle con su cliente y revalida la visibilidad.
  const openCommunityPost = (postId: string) => {
    setCommunityPostHint(planOwner, postId);
    navigate("com");
  };
  // Igual que la publicación: solo viaja el id del club; Comunidad revalida el acceso.
  const openCommunityEvent = (event: HomeCommunityEvent) => {
    setCommunityClubEventsHint(planOwner, event.clubId);
    navigate("com");
  };
  const afterClosingShortcuts = (action: () => void) => {
    afterShortcuts.current = action;
    setShortcutsOpen(false);
  };
  const afterClosingRemaining = (action: () => void) => {
    afterRemaining.current = action;
    setRemainingOpen(false);
  };
  const live = buildVitaLive({ today, suggestion, now, name: user.nombre?.trim().split(/\s+/)[0],
    t, format: (value) => number.format(value), navigate });

  // ---- Explorar ----
  const explore = useExplorePrefs(actor);
  const toggleNotify = (id: Capability["id"]) => {
    if (!explore.toggleNotify(id)) {
      showToast(t("El cambio solo dura esta sesión. Se perderá al reiniciar la aplicación."), "warn");
    }
  };
  const { canManage, owner: medicationOwner } = useMedicationCapabilities();
  const supplements = useSupplementsToday();
  const supplementDoses = supplements.status === "ready" ? supplements.dosesToday : null;
  const weight = useHomeBodyWeight(motor, planOwner);
  const weightProduct = verifiedGoal === GOAL_LABEL.bajar;
  const weightKg = weight.latest?.kg;
  const primaryContact = contactFromProfile(user, 1);
  const contactName = isContactComplete(primaryContact) ? primaryContact.name.trim().split(/\s+/)[0] : null;
  const quickActions = useMemo((): [QuickAction, QuickAction, QuickAction, QuickAction] => {
    const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const bmiNumber = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    // Sin permiso del módulo de medicamentos, los síntomas se registran en el cierre del día.
    const symptomsPage = Boolean(canManage && medicationOwner);
    return [
      supplements.status === "off"
        ? { id: "meal", art: mealArt, label: "Comida", ariaLabel: "Registrar comida", onOpen: openNutritionToday }
        : {
          id: "supplements", art: supplementsArt,
          label: weightProduct ? "Producto" : "Suplementos",
          ariaLabel: weightProduct ? "Registrar tu producto de control de peso" : "Registrar suplementos",
          disabled: supplements.status === "loading",
          loading: supplements.status === "loading",
          meta: supplementDoses === null ? undefined : supplementDoses === 0 ? t("Sin tomas hoy")
            : supplementDoses === 1 ? t("1 toma hoy") : t("{count} tomas hoy", { count: decimal.format(supplementDoses) }),
          onOpen: () => navigate("wellness-supplements"),
        },
      { id: "symptoms", art: symptomsArt, label: "Síntomas", ariaLabel: "Registrar síntomas",
        onOpen: () => { if (symptomsPage) navigate("wellness-symptoms"); else openCloseDay("symptoms"); } },
      { id: "emergency", art: emergencyArt, label: "Emergencia", ariaLabel: "Contacto de emergencia",
        meta: contactName || t("Sin registrar"), tone: contactName ? undefined : "attention",
        onOpen: () => navigate("wellness-emergency") },
      { id: "weight", art: weightArt, label: "Peso", ariaLabel: "Registrar peso",
        meta: weight.bmi !== null ? t("IMC {value}", { value: bmiNumber.format(weight.bmi) })
          : weightKg != null ? t("{value} kg", { value: decimal.format(weightKg) }) : t("Sin registro"),
        onOpen: () => navigate("wellness-weight") },
    ];
  }, [canManage, contactName, locale, medicationOwner, navigate, openCloseDay, openNutritionToday,
    supplementDoses, supplements.status, t, weight.bmi, weightKg, weightProduct]);
  const capabilities = useMemo(
    () => withCommunity(withSupplements(CAPABILITIES.filter(item => item.id !== "sos"), supplementDoses === null ? null : { dosesToday: supplementDoses })),
    [supplementDoses],
  );
  const rail = useMemo(() => railCapabilities(explore.usage, capabilities), [explore.usage, capabilities]);
  const openCapability = (capability: Capability) => {
    if (capability.status !== "available") return;
    explore.recordUse(capability.id);
    setExploreOpen(false);
    if ("screen" in capability.target) navigate(capability.target.screen);
    else if (capability.target.flow === "panic") openPanic();
    else if (capability.target.flow === "supplements") navigate("wellness-supplements");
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
    setHighlightRefresh((key) => key + 1);
    data.rewards.refresh();
    window.dispatchEvent(new Event(MOTOR_DAY_REFRESH));
    void queryClient.invalidateQueries({ queryKey: programKeys.snapshot });
    window.setTimeout(() => event.detail.complete(), REFRESH_SETTLE_MS);
  };

  const name = user.nombre?.trim().split(/\s+/)[0];
  const hour = now.getHours();
  const greeting = hour < 12
    ? name ? t("Buenos días, {name}", { name }) : t("Buenos días")
    : hour < 19
      ? name ? t("Buenas tardes, {name}", { name }) : t("Buenas tardes")
      : name ? t("Buenas noches, {name}", { name }) : t("Buenas noches");
  const dateText = (() => {
    const text = planDate(today.date).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    // "lunes, 7 de diciembre" → "Lunes 7 de diciembre" (Figma).
    const clean = lang === "en" ? text : text.replace(",", "");
    return clean.charAt(0).toLocaleUpperCase(locale) + clean.slice(1);
  })();
  // La entrada sigue el orden de lectura: acciones, plan, generación y Explora.
  const card = (order: number) => entrance.card(order);

  // HomeTodayCard ya ofrece reintentar si falla la lectura del día.
  const showPlanSync = syncingPaidPlan && today.status !== "unavailable";
  const generationCard: ReactNode = artifacts && (isRunning || showPlanSync || finishedHere || failed.length > 0) && (
    <motion.section className="wh-card hm2-generation" aria-label={t("Preparación del plan")}
      data-phase={failed.length ? "failed" : showPlanSync ? "syncing" : finishedHere ? "ready" : "running"} {...card(3)}>
      {finishedHere && (
        <div className="wh-card-head">
          <h2><CompletionCheck animate /> {t("Tu plan y tu bandeja están listos")}</h2>
        </div>
      )}
      {showPlanSync && (
        <div className="wh-card-head">
          <div role="status"><h2>{t("Consultando tu plan…")}</h2></div>
          <IonButton fill="clear" size="small" onClick={() => window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))}>
            {t("Actualizar")}
          </IonButton>
        </div>
      )}
      {isRunning && (
        <>
          <div className="wh-card-head">
            <h2>{t("Estamos preparando tu plan")}</h2>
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

  const paidPlanAssembling = Boolean(paidGeneration && today.status === "none" && (isRunning || syncingPaidPlan));
  const showOnboarding = today.status === "none" && !paidPlanAssembling;

  const remainingTrigger = (
    <HomeRemainingTrigger count={pendingCount} loading={today.status === "loading"}
      expanded={remainingOpen} onOpen={() => setRemainingOpen(true)} />
  );

  return (
    <Screen hideNav className="wh-screen hm2-screen">
      <IonContent ref={contentRef} className="hm2-content" scrollY>
        <IonRefresher slot="fixed" onIonRefresh={refresh} disabled={showOnboarding}>
          <IonRefresherContent />
        </IonRefresher>
        {/* Sin tarjeta del plan lista, Brújula queda oculta y la cabecera conserva Accesos. */}
        <HomeCompass action={compassAction} visible={compassVisible}
          moreOpen={compassOpen} onNavigate={openProtocolStep} onMore={() => setCompassOpen(true)} />
        <div className="hm2-inner">
          <header className="hm2-header">
            <div className="hm2-toolbar">
              <IonButton className="hm2-toolbar-button" aria-label={t("Abrir accesos")} aria-haspopup="dialog" onClick={() => setShortcutsOpen(true)}>
                <IonIcon slot="icon-only" icon={grid} aria-hidden="true" />
              </IonButton>
              <HomeToolbarStats streak={streak} points={points} />
              <IonButton className="hm2-toolbar-button" aria-label={t("Abrir bandeja")} aria-haspopup="dialog" onClick={() => setInboxOpen(true)}>
                <IonIcon slot="icon-only" icon={mailOutline} aria-hidden="true" />
              </IonButton>
              {planOwner && <NotificationsBell open={notificationsOpen} onOpen={() => setNotificationsOpen(true)} />}
            </div>
            <HomeVitaCloud
              headRef={headRef}
              suggestion={dismissed.size ? null : suggestion}
              loading={today.status === "loading"}
              expanded={vita.expanded}
              onOpen={askVita}
              onDismiss={suggestion && suggestion.id !== "ask" ? () => dismiss(suggestion.id) : undefined}
              intro={showVoiceIntro && !dismissed.size && (!suggestion || suggestion.id === "ask") ? { text: introText, startVoice: startHomeVoice } : undefined}
              activeCallLabel={voiceOpen && voiceMinimized ? callLabel || t("Conectando con Vita…") : undefined}
              blocked={overlayOpen || screen !== "home"}
              inView={headInView}
              greeting={greeting}
              localDate={toLocalISODate(now)}
            />
          </header>

          <VitaEntry
            module="home"
            inlineHomeComposer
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
            summary={vitaSummary}
          />

          <HomeQuickActions actions={quickActions} onSeeAll={() => setExploreOpen(true)} motionProps={card(1)} />

          <div className="wh-generation-status" aria-live="polite" aria-atomic="true">
            {isReady && !syncingPaidPlan && t("Tu plan y tu bandeja están listos")}
          </div>

          <div className="hm2-plan-region">
            {showOnboarding ? (
              <motion.section className="hm2-onboarding" aria-labelledby="hm2-onboarding-title" {...card(2)}>
                <header className="hm2-onboarding-head">
                  <HomeSectionTitle id="hm2-onboarding-title" icon={clipboardOutline}>{t("Tu plan de bienestar")}</HomeSectionTitle>
                </header>
                <p>
                  {motor.kind === "unlinked"
                    ? t("Aún no tienes un plan activo. Puedes continuar con tus cuestionarios.")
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
            ) : !paidPlanAssembling ? (
              <motion.div ref={planRef} className="hm2-plan-summary" {...card(2)}>
                <HomeTodayCard
                  today={today}
                  totalDays={data.totalDays}
                  goal={verifiedGoal}
                  motorPlan={motor.kind === "ready"}
                  stepsUnavailable={today.status === "ready" && !today.steps && data.rewards.unavailable}
                  statusMessage={today.status === "unavailable" ? t(motorStatus) : undefined}
                  onOpen={() => navigate("protocol")}
                  onOpenStep={openProtocolStep}
                  trailing={remainingTrigger}
                  onOpenMetrics={openNutritionToday}
                  onRetry={() => window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))}
                />
                <p className="hm2-plan-date">
                  {today.day !== null
                    ? t("{date} · Día {day}", { date: dateText, day: number.format(today.day) })
                    : dateText}
                </p>
              </motion.div>
            ) : null}
          </div>

          {generationCard}

          <HomeExploreRail
            items={planOwner ? rail.filter((item) => item.id !== "community") : rail}
            notify={explore.notify}
            onOpen={openCapability}
            onToggleNotify={toggleNotify}
            cardMotion={(index) => card(4 + index)}
          />

          {planOwner && (
            <HomeCommunitySection
              post={communityPost}
              events={communityEvents}
              onOpenPost={openCommunityPost}
              onOpenEvent={openCommunityEvent}
              onOpenCommunity={() => navigate("com")}
              motionProps={card(9)}
            />
          )}


        </div>
      </IonContent>

      <HomeCompassShortcuts
        open={compassOpen}
        onClose={() => setCompassOpen(false)}
        onDidDismiss={() => {
          setCompassOpen(false);
          const destination = afterCompass.current;
          afterCompass.current = null;
          if (destination) openProtocolStep(destination);
        }}
        onNavigate={(destination) => {
          afterCompass.current = destination;
          setCompassOpen(false);
        }}
      />

      <HomeShortcuts
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onDidDismiss={() => {
          setShortcutsOpen(false);
          const action = afterShortcuts.current;
          afterShortcuts.current = null;
          action?.();
        }}
        onNavigate={(screen) => afterClosingShortcuts(() => navigate(screen))}
        onHydration={() => afterClosingShortcuts(openNutritionToday)}
        onRemaining={() => afterClosingShortcuts(() => setRemainingOpen(true))}
        onInbox={() => afterClosingShortcuts(() => setInboxOpen(true))}
        onAskVita={() => afterClosingShortcuts(askVita)}
        suggestion={suggestion}
        inboxCount={inbox?.length ?? 0}
      />

      <HomeRemaining open={remainingOpen} today={today} exerciseMinutes={exerciseMinutes} unlinked={motor.kind === "unlinked"}
        onClose={() => setRemainingOpen(false)}
        onDidDismiss={() => {
          setRemainingOpen(false);
          const action = afterRemaining.current;
          afterRemaining.current = null;
          action?.();
        }}
        onOpenStep={(screen) => afterClosingRemaining(() => screen === "wellness-diet" ? openNutritionToday() : navigate(screen))}
        onNoPlan={() => afterClosingRemaining(() => motor.kind === "unlinked" ? openTests() : navigate("wellness-goal"))}
      />

      {planOwner && <NotificationsModal isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} />}

      <PatientSheet isOpen={inboxOpen} onRequestClose={() => setInboxOpen(false)}
        onDidDismiss={() => setInboxOpen(false)} heading={t("Bandeja")} headingId="wh-inbox-title" className="wh-inbox-modal">
        <IonContent>
          <div className="wh-inbox-content">
            <section className="wh-inbox" aria-labelledby="wh-inbox-title">
              {inboxStatus === "pending" || inboxStatus === "running" || (inboxStatus === "failed" && paidGeneration?.retrying) ? (
                <div className="wh-inbox-empty" role="status">
                  <p>{t("Preparando tu bandeja")}</p>
                  <IonProgressBar type="indeterminate" aria-label={t("Cargando…")} />
                </div>
              ) : inboxStatus === "failed" ? (
                <div className="wh-inbox-empty">
                  <IonIcon icon={mailOutline} aria-hidden="true" />
                  <p role="alert">{paidGeneration?.retryError
                    ? t("No pudimos reintentar la generación.")
                    : t("No pudimos preparar tu bandeja")}</p>
                  <IonButton fill="outline" disabled={isRunning} onClick={paidGeneration?.retry ?? local.retry}>
                    {t("Reintentar mensajes")}
                  </IonButton>
                </div>
              ) : inbox?.length ? (
                <IonList lines="full" className="wh-inbox-list">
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
                <div className="wh-inbox-empty">
                  <IonIcon icon={mailOutline} aria-hidden="true" />
                  <p>{t("No tienes mensajes nuevos")}</p>
                  {batteriesTotal > 0 && batteriesCompleted === batteriesTotal && planOwner && (
                    <p>{t("{completed} de {total} evaluaciones", {
                      completed: String(batteriesCompleted), total: String(batteriesTotal),
                    })}</p>
                  )}
                  {batteriesCompleted >= batteriesTotal && (
                    <IonButton fill="clear" onClick={() => setInboxOpen(false)}>{t("Volver a Inicio")}</IonButton>
                  )}
                </div>
              )}
            </section>

            {assessments.loading && <IonProgressBar type="indeterminate" aria-label={t("Cargando…")} />}
            {assessments.error && (
              <section className="wh-batteries">
                <h2>{t("Cuestionarios de bienestar")}</h2>
                <p role="alert">{t("No se pudo cargar la lista.")}</p>
                <IonButton expand="block" onClick={() => void assessments.retry()}>{t("Reintentar cuestionarios")}</IonButton>
              </section>
            )}
            {batteriesCompleted < batteriesTotal && (
              <section className="wh-batteries" aria-labelledby="wh-batteries-title">
                <div className="wh-card-head">
                  <h2 id="wh-batteries-title">{t("Cuestionarios de bienestar")}</h2>
                  <span className="wh-counter">
                    {t("{done} de {total}", {
                      done: String(batteriesCompleted),
                      total: String(batteriesTotal),
                    })}
                  </span>
                </div>
                <p className="wh-body">
                  {t("Complétalos a tu ritmo para personalizar mejor tu plan. No bloquean tu día.")}
                </p>
                <IonProgressBar
                  aria-labelledby="wh-batteries-title"
                  value={Math.max(0, batteriesCompleted) / batteriesTotal}
                />
                <IonButton expand="block" onClick={() => { setInboxOpen(false); openTests(); }}>
                  <IonIcon slot="start" icon={clipboardOutline} aria-hidden="true" />
                  {t("Continuar cuestionarios")}
                </IonButton>
              </section>
            )}
          </div>
        </IonContent>
      </PatientSheet>

      <ExploreSheet
        items={capabilities}
        usage={explore.usage}
        isOpen={exploreOpen}
        onDismiss={() => setExploreOpen(false)}
        onDidDismiss={() => {
          const action = afterExplore.current;
          afterExplore.current = null;
          action?.();
        }}
        onInbox={() => { afterExplore.current = () => setInboxOpen(true); setExploreOpen(false); }}
        onNotifications={() => { setExploreOpen(false); navigate("wellness-notifications"); }}
        notify={explore.notify}
        onOpen={openCapability}
        onToggleNotify={toggleNotify}
        onAskVita={() => { afterExplore.current = askVita; setExploreOpen(false); }}
      />

    </Screen>
  );
}
