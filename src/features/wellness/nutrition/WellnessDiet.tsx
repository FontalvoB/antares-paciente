/**
 * Nutrición (aw-perla-viva-refresh, AWA-194–198): vista unificada Hoy / Plan /
 * Historial con la pestaña en la URL. Fuente única de estado: diet-store
 * (diario local) + useMotorDay (metas y menú del servidor) + plan asignado.
 * Los componentes de ./components son presentacionales; este orquestador
 * concentra lecturas, escrituras y feedback.
 */
import { WellnessGuidance } from "../WellnessGuidance";
import { ModuleHeading } from "../../../components/shell/ModuleHeading";
import { useEffect, useState } from "react";
import { IonChip, IonToast, IonSkeletonText, IonButton } from "@ionic/react";
import { motion, useReducedMotion } from "framer-motion";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import {
  getWellnessHomeData,
  localISODate,
  planDay,
} from "../state/wellness-home-store";
import { checkinHistory, checkinOwner } from "../checkin/checkin-store";
import {
  CONTENT_REVIEW_NOTICE,
  MOTOR_DAY_REFRESH,
  useMotorDay,
} from "../calendar/useMotorDay";
import { motorPlanUserId, readUpcomingMotorPlan } from "../calendar/motor-plan-api";
import { readProgramSnapshot } from "../../../services/program/program-service";

import { syncMeal } from "./meal-sync";
import { submitProtocolStep } from "../protocol/protocol-rewards-api";
import { dailyEffects, EFFECT_COPY } from "../checkin/close-day";
import { buildDietDay, buildMotorDietDay, swapAlternatives } from "./diet-plan";
import type { DietDish, DietMacros, MealChoices } from "./diet-plan";
import { parseMealTiming, pickNowMeal } from "./meal-timing";
import {
  addWaterServing,
  removeWaterServing,
  deleteDietMeal,
  listDietEntries,
  measuredTotals,
  syncConfirmedIntake,
  logDietMeal,
  readDietDay,
  readDietPlanDetails,
  restoreDietMeal,
  saveDishChoice,
  savePhotoDraft,
  setDietSimplified,
  updateDietMeal,
} from "./diet-store";
import type { DietEntry, PhotoDraft } from "./diet-store";
import { FOODS, MEAL_IDS } from "./meal-catalog";
import type { FoodId, MealId } from "./meal-catalog";
import { readNutritionTab, writeNutritionTab } from "./nutrition-tab";
import type { NutritionTab } from "./nutrition-tab";
import { pickSuggestion, dietMessage } from "./diet-message";
import {
  hapticError,
  hapticSuccess,
  REDUCED,
  SPRING,
  useOnline,
} from "./nutrition-feedback";
import { useNutritionFormat } from "./nutrition-format";
import { NutritionTabs } from "./components/NutritionTabs";
import { TodaySummary } from "./components/TodaySummary";
import { QuickActions } from "./components/QuickActions";
import { WaterCard } from "./components/WaterCard";
import { IonIcon } from "@ionic/react";
import { timeOutline } from "ionicons/icons";
import { TodayMealCard } from "./components/TodayMealCard";
import { NowMealCard } from "./components/NowMealCard";
import { DietStateCard } from "./components/DietStateCard";
import { PlanEndedNotice } from "./components/PlanEndedNotice";
import { nutritionPlanEnded } from "./plan-ended";

import { SwapSheet } from "./components/SwapSheet";
import { CaptureFlow } from "./components/CaptureFlow";
import type { CapturePhase } from "./components/CaptureFlow";
import { PlanTab } from "./components/PlanTab";
import type { DayPlan } from "./components/PlanTab";
import { catalogDraft } from "./manual-entry";
import { parsePhoto } from "./photo-draft";
import { HistoryTab } from "./components/HistoryTab";
import { PlanShareCard } from "./components/PlanShareCard";
import type { FollowingDays } from "./components/PlanShareCard";
import { motorShareExercise } from "./plan-share";
import "../wellness.css";
import "../protocol/wellness-protocol.css";
import "../wellness-plan-surface.css";
import "./wellness-diet.css";
import { NutritionPlanTab } from "../../../components/nutrition/NutritionPlanTab";
import {
  useMyNutritionPlan,
  type UseMyNutritionPlanResult,
} from "../../../hooks/useMyNutritionPlan";
import { VitaEntry, useVitaPanel, vitaBubble } from "../vita";
import { useQueryClient } from "@tanstack/react-query";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { SupplementRegisterSheet } from "../supplements/SupplementRegisterSheet";
import { supplementCopy } from "../supplements/supplement-form";

export function WellnessDiet() {
  const [today, setToday] = useState(() => new Date());
  const date = localISODate(today);
  useEffect(() => {
    const refresh = () => setToday(new Date());
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(
      refresh,
      Math.max(1, next.getTime() - now.getTime()),
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);

  const account = motorPlanUserId();
  return account ? (
    <AssignedDietDay key={account + date} account={account} today={today} />
  ) : (
    <WellnessDietDay key={date} today={today} />
  );
}

function AssignedDietDay({ account, today }: { account: string; today: Date }) {
  const assigned = useMyNutritionPlan(account);
  return <WellnessDietDay today={today} assigned={assigned} />;
}

interface CaptureState {
  meal: MealId;
  phase: CapturePhase;
  key: number;
}

function WellnessDietDay({
  today,
  assigned,
}: {
  today: Date;
  assigned?: UseMyNutritionPlanResult;
}) {
  const { user, showToast } = useApp();
  // AWA-209: registro rápido de suplemento desde Nutrición Hoy.
  const medicationAccess = useMedicationCapabilities();
  const queryClient = useQueryClient();
  const [supplementOpen, setSupplementOpen] = useState(false);
  const fmt = useNutritionFormat();
  const { t, lang, format } = fmt;
  const online = useOnline();
  const reduced = useReducedMotion();
  const todayIso = localISODate(today);
  const [tab, setTabState] = useState<NutritionTab>(() =>
    readNutritionTab("hoy"),
  );
  const home = getWellnessHomeData(user?.nombre ?? "", today);
  const motor = useMotorDay({ includeMenu: true });
  const targets = motor.kind === "ready" ? motor.day.nutrition : undefined;
  const displayDay =
    motor.kind === "ready"
      ? motor.day.today
      : motor.kind === "legacy"
        ? home.day
        : null;
  const showAssignedPlan = Boolean(
    assigned && (assigned.plan || assigned.isLoading || assigned.error),
  );
  // N5: tras endDate el backend deja currentDay fijo; se muestra el día del motor.
  const planEnded = nutritionPlanEnded(assigned?.plan, localISODate(today));
  const heroDay =
    tab === "plan" && assigned?.plan && !planEnded
      ? assigned.plan.currentDay
      : displayDay;
  const legacy = motor.kind === "legacy";
  const serverMenu = motor.kind === "ready" ? motor.day.mealPlan : undefined;
  const lighterDinner =
    motor.kind === "ready" && motor.day.lighterDinner === true;
  const localPrefs = readDietPlanDetails();
  const prefs = serverMenu ?? localPrefs;
  const [log, setLog] = useState(() => readDietDay(today, home.plan.startDate));
  const [saveError, setSaveError] = useState(false);
  const accountId = motorPlanUserId();
  // El emisor se carga bajo demanda con la captura de Vita.
  const VITA_INTAKE_REFRESH = "vita:intake-refresh";
  useEffect(() => {
    if (!accountId) return;
    let request: AbortController | undefined;
    const refresh = () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      void readProgramSnapshot({ expectedUserId: accountId, signal }).then(
        (snapshot) => {
          if (signal.aborted || motorPlanUserId() !== accountId) return;
          try {
            if (syncConfirmedIntake(accountId, todayIso, snapshot))
              setLog(readDietDay(today, home.plan.startDate));
          } catch {
            setSaveError(true);
          }
        },
        () => {
          /* Sin red se conserva el diario de la cuenta. */
        },
      );
    };
    window.addEventListener(VITA_INTAKE_REFRESH, refresh);
    refresh();
    return () => {
      request?.abort();
      window.removeEventListener(VITA_INTAKE_REFRESH, refresh);
    };
  }, [accountId, todayIso, today, home.plan.startDate]);
  const [capture, setCapture] = useState<CaptureState | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [waterMenu, setWaterMenu] = useState(false);
  const [swapNow, setSwapNow] = useState<MealId | null>(null);
  // N11: una comida desplegada a la vez.
  const [openMeal, setOpenMeal] = useState<MealId | null>(null);
  const vitaPanel = useVitaPanel();
  const motorDay = motor.kind === "ready" ? motor.day : undefined;
  const whyLines = (motorDay?.why ?? []).map((line) =>
    lang === "en" ? line.en : line.es,
  );
  const phaseName = motorDay?.exercise?.phase.name;
  const [celebrated, setCelebrated] = useState<MealId | null>(null);
  const setTab = (next: NutritionTab) => setTabState(next);
  useEffect(() => {
    writeNutritionTab(tab);
  }, [tab]);

  const localEffects = legacy
    ? dailyEffects(todayIso, checkinHistory(checkinOwner(user)), home.day)
    : null;
  const autoSimple =
    serverMenu?.simplified ??
    (legacy && (log.autoSimple || localEffects?.nutrition.simpleMenu === true));
  const simplified = autoSimple || (legacy && log.manualSimple);

  /** Menú de una fecha con sus elecciones; null si esa fecha no tiene menú disponible. */
  function buildPlan(date: Date, choices: MealChoices) {
    const iso = localISODate(date);
    if (serverMenu && targets)
      return iso === todayIso
        ? buildMotorDietDay(serverMenu, targets.kcal, choices)
        : null;
    if (!legacy || iso < home.plan.startDate) return null;
    return buildDietDay(
      { ...home.plan, weightKg: localPrefs.weightKg },
      iso === todayIso ? home.day : planDay(home.plan.startDate, date),
      prefs,
      choices,
      simplified,
    );
  }

  const legacyPlan = legacy
    ? buildDietDay(
        { ...home.plan, weightKg: localPrefs.weightKg },
        home.day,
        prefs,
        log.choices,
        simplified,
      )
    : null;
  const plan = buildPlan(today, log.choices);
  // N6: sin menú (error, sin plan del motor, bloqueado) se explica con salida clara.
  const noMenuState =
    !plan &&
    (motor.kind === "error" ||
      motor.kind === "unlinked" ||
      motor.kind === "locked")
      ? motor.kind
      : null;
  const waterGoal = targets?.waterMl ?? legacyPlan?.waterMl ?? null;
  const macroGoal = targets ?? legacyPlan?.total;
  const fiberGoal = targets?.fiberG ?? legacyPlan?.fiberG;
  const goal: DietMacros | undefined =
    macroGoal && fiberGoal !== undefined
      ? {
          kcal: targets?.kcal ?? home.plan.kcal,
          proteinG: macroGoal.proteinG,
          carbsG: macroGoal.carbsG,
          fatG: macroGoal.fatG,
        }
      : undefined;
  const eaten = Object.values(log.eaten).filter(
    (meal): meal is NonNullable<typeof meal> => Boolean(meal),
  );
  const consumed = measuredTotals(eaten);
  const measuredFiber = eaten.flatMap(({ values }) =>
    "fiberG" in values && values.fiberG !== null ? [values.fiberG] : [],
  );
  // N13: catálogo en revisión → nota con ícono dentro de «Por qué este plan».
  const catalogInReview =
    motor.kind === "ready" &&
    !!motor.day.unavailableContent?.includes("food-catalog");
  // N9: fase y día del plan en una línea pequeña del héroe.
  const phaseLabel = phaseName
    ? lang === "en"
      ? phaseName.en
      : phaseName.es
    : undefined;
  const heroKicker =
    displayDay != null
      ? [phaseLabel, t("Día {day}", { day: format(displayDay) })]
          .filter(Boolean)
          .join(" · ")
      : phaseLabel;
  const nextPending = plan?.meals.find((meal) => !log.eaten[meal.id]);
  // N2: la comida que toca según el horario del plan (o el horario por defecto).
  const mealTimes = parseMealTiming(assigned?.plan?.mealTiming);
  const nowMeal = plan
    ? pickNowMeal(
        plan.meals,
        (id) => Boolean(log.eaten[id]),
        new Date(),
        mealTimes,
      )
    : undefined;
  // Las acciones rápidas registran la comida de «Ahora» (la misma de la tarjeta);
  // si no hay una por horario, la primera sin registrar.
  const quickMeal = nowMeal ?? nextPending;
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  // Pendiente: pasó más de una hora desde la hora del plan.
  const isOverdue = (time: string) => {
    const [h, m] = time.split(":").map(Number);
    return nowMinutes > h * 60 + m + 60;
  };
  const ingredients = (dish: DietDish) =>
    dish.ingredients.map(({ id, name, grams }) => {
      const known = Object.hasOwn(FOODS, id);
      const line = known
        ? catalogDraft({ food: id as FoodId, amount: grams, unit: "g" }, lang)
        : undefined;
      return {
        name: name ? (lang === "en" ? name.en : name.es) : (line?.name ?? id),
        code: line?.code,
        amount: grams,
        unit: "g" as const,
        values: line ? parsePhoto(line.values) : null,
      };
    });
  const dishName = (dish: DietDish) =>
    dish.ingredients
      .map(({ id, name }) =>
        name ? (lang === "en" ? name.en : name.es) : t(FOODS[id as FoodId][0]),
      )
      .join(" · ");
  const activeDish = capture
    ? plan?.meals.find(({ id }) => id === capture.meal)
    : undefined;
  // Lectura directa del diario: `update` re-renderiza tras cada escritura.
  const [, retryHistory] = useState(0);
  let history;
  if (tab === "historial") {
    try {
      const entries = listDietEntries(true).sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          MEAL_IDS.indexOf(a.id) - MEAL_IDS.indexOf(b.id),
      );
      const meals: Record<string, number> = {};
      for (const entry of entries)
        meals[entry.date] = (meals[entry.date] ?? 0) + 1;
      history = { entries, meals };
    } catch {
      history = null;
    }
  }
  const suggestion =
    tab !== "hoy" || !plan
      ? null
      : pickSuggestion({
          now: new Date(),
          consumed,
          goal,
          nextMeal: nextPending
            ? {
                id: nextPending.id,
                label: nextPending.label,
                proteinG: nextPending.proteinG,
              }
            : undefined,
          waterMl: log.waterMl,
          waterGoalMl: waterGoal,
        });

  const message =
    tab === "hoy" && plan
      ? dietMessage(suggestion, fmt, whyLines[0])
      : undefined;
  const messageId = todayIso + "-" + (suggestion?.kind ?? "plan");
  useEffect(() => {
    if (message)
      return vitaBubble.say({ id: messageId, source: "diet", text: message });
  }, [messageId, message]);

  function update(action: () => void) {
    try {
      action();
      setLog(readDietDay(today, home.plan.startDate));
      setSaveError(false);
      return true;
    } catch {
      setSaveError(true);
      hapticError();
      return false;
    }
  }

  const syncDate = accountId && online && motor.kind === "ready"
    ? motor.day.todayLocalDate : undefined;

  function uploadMeal(date: string, id: MealId, values: Parameters<typeof logDietMeal>[3]) {
    if (!accountId || accountId !== motorPlanUserId() || !values.items?.length ||
        date !== syncDate) return;
    void syncMeal(accountId, date, id, values).then(() => {
      if (motorPlanUserId() === accountId) retryHistory(n => n + 1);
    }).catch(() => {
      if (motorPlanUserId() === accountId)
        showToast(t("Comida guardada en este dispositivo. No se pudo sincronizar."), "warn");
    });
  }

  function recordMeal(
    id: MealId,
    option: number,
    values: Parameters<typeof logDietMeal>[3],
  ) {
    const account = motorPlanUserId();
    const saved = update(() =>
      logDietMeal(today, id, option, values, !account),
    );
    if (saved) {
      hapticSuccess();
      setCelebrated(id);
      showToast(t("Comida registrada"), "ok");
      uploadMeal(todayIso, id, values);
    }
    if (saved && account && motor.kind === "ready") {
      void submitProtocolStep(account, motor.day.todayLocalDate, "diet").catch(
        () => {
          hapticError();
          showToast(
            t("No pudimos guardar el paso. Inténtalo de nuevo."),
            "warn",
          );
        },
      );
    }
    return saved;
  }

  function openCapture(id: MealId, phase?: CapturePhase) {
    setSaveError(false);
    setCapture({
      meal: id,
      phase: phase ?? (log.pending[id] ? "review" : "capture"),
      key: Date.now(),
    });
    setCaptureOpen(true);
  }

  function closeCapture() {
    setCaptureOpen(false);
    setSaveError(false);
  }

  // Cada suma de agua se puede deshacer (un toque de más no queda para siempre).
  const [waterUndo, setWaterUndo] = useState<{
    ml: number;
    key: number;
  } | null>(null);
  const addWater = (ml: number) => {
    const saved = update(() => addWaterServing(today, ml));
    if (saved) setWaterUndo({ ml, key: Date.now() });
    return saved;
  };
  const demo = !motorPlanUserId();

  const planFor = (date: Date): DayPlan => {
    const iso = localISODate(date);
    if (iso === todayIso) return { plan, eaten: log.eaten };
    const day = readDietDay(date, home.plan.startDate);
    const dayPlan = buildPlan(date, day.choices);
    return {
      plan: dayPlan,
      eaten: day.eaten,
      unavailable:
        serverMenu && iso !== todayIso
          ? t("El menú de ese día aparece cuando llegue la fecha.")
          : undefined,
    };
  };

  function swapDish(date: Date, id: MealId, option: number) {
    if (!update(() => saveDishChoice(date, id, option))) return false;
    // El plan del motor descarta elecciones fuera de presupuesto: se verifica que se conservó.
    const kept = buildPlan(
      date,
      readDietDay(date, home.plan.startDate).choices,
    )?.meals.find((meal) => meal.id === id);
    return kept?.option === option;
  }

  // AWA-249: hoy sale de lo que ya muestra la pantalla; los días siguientes, del motor
  // (proyección) o del plan local. Las elecciones de plato guardadas se aplican igual.
  const shareToday = plan
    ? {
        date: todayIso,
        meals: plan.meals,
        exercise: motorDay
          ? motorShareExercise(motorDay.status.state, motorDay.exercise)
          : undefined,
      }
    : null;
  async function loadFollowingDays(
    count: number,
    signal: AbortSignal,
  ): Promise<FollowingDays> {
    const account = motorPlanUserId();
    if (motorDay && serverMenu && targets) {
      if (!account) throw new Error("Session changed");
      const upcoming = await readUpcomingMotorPlan(account, count, motorDay, signal);
      return {
        endsEarly: upcoming.days.length < count,
        days: upcoming.days.map((day) => {
          const [y, m, d] = day.date.split("-").map(Number);
          const choices = readDietDay(new Date(y, m - 1, d), home.plan.startDate).choices;
          const dayPlan = day.mealPlan
            ? buildMotorDietDay(day.mealPlan, day.nutrition.kcal, choices)
            : null;
          return {
            date: day.date,
            meals: dayPlan?.meals ?? null,
            exercise: motorShareExercise(day.state, day.exercise),
          };
        }),
      };
    }
    if (!legacy) throw new Error("Plan unavailable");
    return {
      days: Array.from({ length: count }, (_, index) => {
        const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index + 1);
        return {
          date: localISODate(date),
          meals: buildPlan(date, readDietDay(date, home.plan.startDate).choices)?.meals ?? null,
        };
      }),
    };
  }

  const transition = reduced ? REDUCED : SPRING.default;
  const dateLabel = today.toLocaleDateString(
    lang === "en" ? "en-US" : "es-CO",
    { weekday: "long", day: "numeric", month: "long" },
  );

  return (
    <Screen>
      <Scroll className="wp-scroll wl-diet-scroll wl-pv">
        <header className="wl-diet-header">
          {/* Volver: lo pinta la barra común con el historial (aw-ux-base). SOS: carril de cabecera global. */}
          <h1 className="wl-diet-title"><ModuleHeading module="nutrition">{t("Nutrición")}</ModuleHeading></h1>
          <p className="wl-diet-subtitle">
            <span className="wl-diet-date">{dateLabel}</span>
            {heroDay != null && tab !== "hoy" && (
              <> · {t("Día {day}", { day: format(heroDay) })}</>
            )}
          </p>
        </header>

        <div className="wl-diet-body">
          {/* AWA-199: pestañas primero; el aviso legal, compacto, debajo. */}
          <NutritionTabs value={tab} onChange={setTab} />

          <motion.div
            key={tab}
            id="wl-diet-panel"
            role="tabpanel"
            aria-labelledby={`wl-diet-tab-${tab}`}
            className="wl-diet-panel"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition}
          >
            {planEnded && tab !== "historial" && <PlanEndedNotice fmt={fmt} />}
            {tab === "hoy" && (
              <>
                {localEffects?.nutrition.blockCuts && (
                  <p className="wl-glass">
                    {t(
                      localEffects.messages.includes(EFFECT_COPY.dizziness)
                        ? EFFECT_COPY.dizziness
                        : EFFECT_COPY.hunger,
                    )}
                  </p>
                )}
                {saveError && !captureOpen && (
                  <p role="alert">
                    {t("No se pudo guardar el registro. Inténtalo de nuevo.")}
                  </p>
                )}
                {noMenuState ? (
                  <DietStateCard
                    state={noMenuState}
                    detail={
                      motor.kind === "locked" && motor.contentReview
                        ? t(CONTENT_REVIEW_NOTICE)
                        : undefined
                    }
                    onRetry={() =>
                      window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))
                    }
                    onAskVita={() => vitaPanel.open()}
                    fmt={fmt}
                  />
                ) : (
                  <TodaySummary
                    consumed={consumed}
                    goal={goal}
                    loading={motor.kind === "loading"}
                    unavailable={
                      motor.kind === "locked"
                        ? t(
                            motor.contentReview
                              ? CONTENT_REVIEW_NOTICE
                              : "Plan bloqueado",
                          )
                        : t("Día del plan no disponible")
                    }
                    kicker={heroKicker}
                    fiber={
                      fiberGoal !== undefined
                        ? {
                            goal: fiberGoal,
                            measured:
                              measuredFiber.length &&
                              measuredFiber.length === eaten.length
                                ? measuredFiber.reduce(
                                    (total, value) => total + value,
                                    0,
                                  )
                                : undefined,
                          }
                        : undefined
                    }
                    fmt={fmt}
                  />
                )}
                {nowMeal && plan && (
                  <NowMealCard
                    meal={nowMeal}
                    time={mealTimes[nowMeal.id]}
                    dishName={dishName(nowMeal)}
                    online={online}
                    hasDraft={Boolean(log.pending[nowMeal.id])}
                    canSwap={swapAlternatives(plan, nowMeal.id).length > 0}
                    fmt={fmt}
                    onEat={() =>
                      recordMeal(nowMeal.id, nowMeal.option, {
                        items: ingredients(nowMeal),
                        kcal: nowMeal.kcal,
                        proteinG: nowMeal.proteinG,
                        carbsG: nowMeal.carbsG,
                        fatG: nowMeal.fatG,
                      })
                    }
                    onPhoto={() => openCapture(nowMeal.id)}
                    onSwap={() => setSwapNow(nowMeal.id)}
                  />
                )}
                <SwapSheet
                  plan={plan}
                  mealId={swapNow}
                  onClose={() => setSwapNow(null)}
                  onSwap={(id, option) => swapDish(today, id, option)}
                  dishName={dishName}
                  fmt={fmt}
                />
                {/* N1: el agua vive en el resumen del día, como vasos tocables. */}
                <WaterCard
                  waterMl={log.waterMl}
                  goalMl={waterGoal}
                  menuOpen={waterMenu}
                  onMenuOpenChange={setWaterMenu}
                  onAdd={addWater}
                  fmt={fmt}
                />
                {(plan || medicationAccess.canManage) && (
                  <QuickActions
                    online={online}
                    noPendingMeal={!quickMeal}
                    onPhoto={() =>
                      quickMeal &&
                      openCapture(
                        quickMeal.id,
                        log.pending[quickMeal.id] ? "review" : "capture",
                      )
                    }
                    onManual={() =>
                      quickMeal && openCapture(quickMeal.id, "manual")
                    }
                    onWater={() => addWater(250)}
                    onWaterMenu={() => setWaterMenu(true)}
                    {...(medicationAccess.canManage
                      ? { onSupplement: () => setSupplementOpen(true) }
                      : {})}
                  />
                )}
                {!nextPending && plan && (
                  <p className="wl-diet-meta" role="status">
                    {t(
                      "Ya registraste las 4 comidas de hoy. Puedes corregirlas en Historial.",
                    )}
                  </p>
                )}
                {/* N8: sin menú no hay comidas que listar; el estado lo explica arriba. */}
                {plan && (
                  <section
                    className="wl-diet-meals"
                    aria-labelledby="wl-diet-meals-title"
                  >
                    <div className="wl-diet-meals-head">
                      <h2 id="wl-diet-meals-title">{t("Comidas de hoy")}</h2>
                      <strong role="status" className="wl-num">
                        {t("{count} de 4 comidas registradas", {
                          count: format(eaten.length),
                        })}
                      </strong>
                    </div>
                    {plan.meals.map((meal) => (
                      <TodayMealCard
                        key={meal.id}
                        meal={meal}
                        entry={log.eaten[meal.id]}
                        hasDraft={Boolean(log.pending[meal.id])}
                        celebrate={celebrated === meal.id}
                        now={nowMeal?.id === meal.id}
                        plannedTime={mealTimes[meal.id]}
                        overdue={isOverdue(mealTimes[meal.id])}
                        note={
                          meal.id === "dinner" &&
                          (lighterDinner ||
                            localEffects?.nutrition.earlierDinner)
                            ? t(EFFECT_COPY.dinner)
                            : undefined
                        }
                        online={online}
                        open={openMeal === meal.id}
                        onToggle={() =>
                          setOpenMeal((current) =>
                            current === meal.id ? null : meal.id,
                          )
                        }
                        fmt={fmt}
                        onEat={() =>
                          recordMeal(meal.id, meal.option, {
                            items: ingredients(meal),
                            kcal: meal.kcal,
                            proteinG: meal.proteinG,
                            carbsG: meal.carbsG,
                            fatG: meal.fatG,
                          })
                        }
                        onPhoto={() => openCapture(meal.id)}
                        canSwap={
                          !log.eaten[meal.id] &&
                          swapAlternatives(plan, meal.id).length > 0
                        }
                        onSwap={() => setSwapNow(meal.id)}
                      />
                    ))}
                  </section>
                )}
                {catalogInReview && (
                  <p className="wl-diet-why-review" role="status">
                    <IonIcon icon={timeOutline} aria-hidden="true" />
                    <span>{t(CONTENT_REVIEW_NOTICE)}</span>
                  </p>
                )}
              </>
            )}

            {tab === "plan" &&
              (showAssignedPlan && assigned ? (
                <NutritionPlanTab
                  plan={assigned.plan}
                  ended={planEnded}
                  isLoading={assigned.isLoading}
                  error={assigned.error}
                  onRetry={() => void assigned.refetch()}
                  fallbackRows={[]}
                  locale={lang === "en" ? "en-US" : "es-CO"}
                />
              ) : (
                <PlanTab
                  today={today}
                  startDate={home.plan.startDate}
                  planFor={planFor}
                  onSwap={swapDish}
                  fmt={fmt}
                >
                  {/* AWA-241: compartir va justo después del menú del día. */}
                  {shareToday && (
                    <PlanShareCard
                      today={shareToday}
                      loadFollowing={loadFollowingDays}
                      onShared={(outcome) =>
                        showToast(
                          outcome === "copied"
                            ? t("Plan copiado. Pégalo en la app donde quieras compartirlo.")
                            : t("No se pudo compartir el plan. Inténtalo de nuevo."),
                          outcome === "copied" ? "ok" : "warn",
                        )
                      }
                      fmt={fmt}
                    />
                  )}
                  {(serverMenu || legacy) && (
                    <section
                      className="wl-glass wl-diet-preferences-card"
                      aria-labelledby="wl-diet-prefs-title"
                    >
                      <h2 id="wl-diet-prefs-title">
                        {t("Preferencias de alimentación")}
                      </h2>
                      <div className="wl-diet-preferences">
                        <IonChip outline={!prefs.vegetarian}>
                          {prefs.vegetarian
                            ? t("Vegetariana")
                            : t("Vegetariana: no")}
                        </IonChip>
                        <IonChip outline={!prefs.dairyFree}>
                          {prefs.dairyFree
                            ? t("Sin lácteos")
                            : t("Sin lácteos: no")}
                        </IonChip>
                      </div>
                      <button
                        type="button"
                        className={`wl-chip${simplified ? " is-selected" : ""}`}
                        aria-pressed={simplified}
                        disabled={!legacy || autoSimple}
                        onClick={() =>
                          update(() => setDietSimplified(!log.manualSimple))
                        }
                      >
                        {t("Modo simplificado")}
                      </button>
                      {simplified && (
                        <p role="status">
                          {serverMenu?.simplified ||
                          localEffects?.nutrition.simpleMenu
                            ? t(EFFECT_COPY.simpleMenu)
                            : log.autoSimple
                              ? t(
                                  "El menú tiene menos opciones porque registraste menos del 60 % de las comidas en cada uno de los dos días anteriores.",
                                )
                              : t(
                                  "El menú tiene menos opciones para que sea más fácil elegir.",
                                )}
                        </p>
                      )}
                    </section>
                  )}
                  {saveError && (
                    <p role="alert">
                      {t("No se pudo guardar el registro. Inténtalo de nuevo.")}
                    </p>
                  )}
                </PlanTab>
              ))}
            {tab === "plan" && showAssignedPlan && assigned && shareToday && (
              <PlanShareCard
                today={shareToday}
                loadFollowing={loadFollowingDays}
                menuFromToday
                onShared={(outcome) =>
                  showToast(
                    outcome === "copied"
                      ? t("Plan copiado. Pégalo en la app donde quieras compartirlo.")
                      : t("No se pudo compartir el plan. Inténtalo de nuevo."),
                    outcome === "copied" ? "ok" : "warn",
                  )
                }
                fmt={fmt}
              />
            )}

            {tab === "historial" &&
              (motor.kind === "loading" ? (
                <div aria-busy="true" className="meal-loading">
                  <IonSkeletonText animated />
                  <IonSkeletonText animated />
                </div>
              ) : !history ? (
                <div className="wl-diet-empty" role="alert">
                  <p>{t("No pudimos leer el historial.")}</p>
                  <IonButton onClick={() => retryHistory((i) => i + 1)}>
                    {t("Reintentar")}
                  </IonButton>
                </div>
              ) : (
                <HistoryTab
                  today={today}
                  syncDate={syncDate}
                  startDate={home.plan.startDate}
                  entries={history.entries}
                  meals={history.meals}
                  targetKcal={targets?.kcal ?? legacyPlan?.total.kcal}
                  onGoToday={() => {
                    setTab("hoy");
                    if (quickMeal) openCapture(quickMeal.id, "manual");
                  }}
                  fmt={fmt}
                  onDelete={(entry: DietEntry) => {
                    let removed: DietEntry | null = null;
                    update(() => {
                      removed = deleteDietMeal(entry.date, entry.id, demo);
                    });
                    return removed;
                  }}
                  onUndo={(entry) => update(() => restoreDietMeal(entry, demo))}
                  onEdit={(entry, values) => {
                    const edited = { ...values, foodAnalysisId: entry.values.foodAnalysisId };
                    const saved = update(() => updateDietMeal(entry.date, entry.id, edited));
                    if (saved) uploadMeal(entry.date, entry.id, edited);
                    return saved;
                  }}
                />
              ))}
          </motion.div>
          {/* Pase 2: el aviso legal va al pie como nota; no ocupa el primer pliegue. */}
          <WellnessGuidance
            kind="diet"
            className="wl-diet-notice"
            icon
            pendingAsGeneral
          />
        </div>
      </Scroll>

      {capture && activeDish && (
        <CaptureFlow
          key={capture.key}
          open={captureOpen}
          mealLabel={t(activeDish.label)}
          initialPhase={capture.phase}
          draft={log.pending[capture.meal]}
          online={online}
          saveError={saveError}
          fmt={fmt}
          onDraftChange={(draft?: PhotoDraft) =>
            update(() => savePhotoDraft(today, capture.meal, draft))
          }
          onConfirm={(values) =>
            recordMeal(capture.meal, activeDish.option, values)
          }
          onClose={closeCapture}
        />
      )}
      <IonToast
        key={waterUndo?.key}
        isOpen={Boolean(waterUndo)}
        message={
          waterUndo
            ? t("Sumaste {amount} de agua.", { amount: fmt.ml(waterUndo.ml) })
            : ""
        }
        duration={4000}
        position="top"
        cssClass="app-toast wellness-reminder-toast"
        buttons={[
          {
            text: t("Deshacer"),
            role: "cancel",
            handler: () => {
              const last = waterUndo;
              if (last) update(() => removeWaterServing(today, last.ml));
            },
          },
        ]}
        onDidDismiss={() => setWaterUndo(null)}
      />
      {medicationAccess.owner && medicationAccess.canManage && (
        <SupplementRegisterSheet
          isOpen={supplementOpen}
          owner={medicationAccess.owner}
          onDismiss={() => setSupplementOpen(false)}
          onSaved={(productType) => {
            setSupplementOpen(false);
            showToast(t(supplementCopy(productType).saved), "ok");
            void queryClient.invalidateQueries({
              queryKey: ["medications", "workspace", medicationAccess.owner],
            });
          }}
        />
      )}
      <VitaEntry
        module="diet"
        companion={{
          meal: nowMeal ? t(nowMeal.label) : undefined,
          water: log.waterMl,
          goal: waterGoal,
          reason: whyLines[0],
          unavailable: motor.kind === "loading" || motor.kind === "error",
        }}
        composer={false}
        summary={{
          day: displayDay ?? undefined,
          kcalGoal:
            targets?.kcal ??
            (legacyPlan ? Math.round(home.plan.kcal) : undefined),
          kcalLogged:
            consumed.kcal == null ? undefined : Math.round(consumed.kcal),
          mealsLogged: eaten.length,
          mealsTotal: MEAL_IDS.length,
          simplified: plan ? simplified : undefined,
          vegetarian: plan ? prefs.vegetarian : undefined,
        }}
      />
    </Screen>
  );
}
