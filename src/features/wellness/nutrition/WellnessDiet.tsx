/**
 * Nutrición (aw-perla-viva-refresh, AWA-194–198): vista unificada Hoy / Plan /
 * Historial con la pestaña en la URL. Fuente única de estado: diet-store
 * (diario local) + useMotorDay (metas y menú del servidor) + plan asignado.
 * Los componentes de ./components son presentacionales; este orquestador
 * concentra lecturas, escrituras y feedback.
 */
import { WellnessGuidance } from "../WellnessGuidance";
import { useEffect, useState } from "react";
import { IonChip } from "@ionic/react";
import { motion, useReducedMotion } from "framer-motion";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import {
  getWellnessHomeData,
  localISODate,
  planDay,
} from "../state/wellness-home-store";
import { checkinHistory, checkinOwner } from "../checkin/checkin-store";
import { CONTENT_REVIEW_NOTICE, useMotorDay } from "../calendar/useMotorDay";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { submitProtocolStep } from "../protocol/protocol-rewards-api";
import { dailyEffects, EFFECT_COPY } from "../checkin/close-day";
import { buildDietDay, buildMotorDietDay, sumMacros } from "./diet-plan";
import type { DietMacros, MealChoices } from "./diet-plan";
import {
  addWaterServing,
  deleteDietMeal,
  listDietEntries,
  logDietMeal,
  mealsLoggedByDate,
  readDietDay,
  readDietPlanDetails,
  restoreDietMeal,
  saveDishChoice,
  savePhotoDraft,
  setDietSimplified,
  updateDietMeal,
} from "./diet-store";
import type { DietEntry, PhotoDraft, PhotoEstimate } from "./diet-store";
import { MEAL_IDS } from "./meal-catalog";
import type { MealId } from "./meal-catalog";
import { readNutritionTab, writeNutritionTab } from "./nutrition-tab";
import type { NutritionTab } from "./nutrition-tab";
import {
  dismissSuggestion,
  isSuggestionDismissed,
  pickSuggestion,
} from "./nutrition-suggestion";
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
import { VitaSuggestion } from "./components/VitaSuggestion";
import { TodayMealCard } from "./components/TodayMealCard";
import { CaptureFlow } from "./components/CaptureFlow";
import type { CapturePhase } from "./components/CaptureFlow";
import { PlanTab } from "./components/PlanTab";
import type { DayPlan } from "./components/PlanTab";
import { HistoryTab } from "./components/HistoryTab";
import "../wellness.css";
import "../protocol/wellness-protocol.css";
import "../wellness-plan-surface.css";
import "./wellness-diet.css";
import { NutritionPlanTab } from "../../../components/nutrition/NutritionPlanTab";
import {
  useMyNutritionPlan,
  type UseMyNutritionPlanResult,
} from "../../../hooks/useMyNutritionPlan";
import { VitaEntry, useVitaPanel } from "../vita";
import { useQueryClient } from "@tanstack/react-query";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { SupplementRegisterSheet } from "../supplements/SupplementRegisterSheet";
import { HomeDock } from "../home/HomeDock";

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
  const { user, showToast, openVoice } = useApp();
  const vita = useVitaPanel();
  // AWA-209: registro rápido de suplemento desde Nutrición Hoy.
  const medicationAccess = useMedicationCapabilities();
  const queryClient = useQueryClient();
  const [supplementOpen, setSupplementOpen] = useState(false);
  const askVita = () => {
    if (!vita.open()) openVoice();
  };
  const fmt = useNutritionFormat();
  const { t, lang, energy, grams, macros, format } = fmt;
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
  const heroDay =
    tab === "plan" && assigned?.plan ? assigned.plan.currentDay : displayDay;
  const legacy = motor.kind === "legacy";
  const serverMenu = motor.kind === "ready" ? motor.day.mealPlan : undefined;
  const lighterDinner =
    motor.kind === "ready" && motor.day.lighterDinner === true;
  const localPrefs = readDietPlanDetails();
  const prefs = serverMenu ?? localPrefs;
  const [log, setLog] = useState(() => readDietDay(today, home.plan.startDate));
  const [saveError, setSaveError] = useState(false);
  const [capture, setCapture] = useState<CaptureState | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [waterMenu, setWaterMenu] = useState(false);
  const [celebrated, setCelebrated] = useState<MealId | null>(null);
  const [dismissed, setDismissed] = useState(() =>
    isSuggestionDismissed(todayIso),
  );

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
  const consumed = sumMacros(eaten.map((meal) => meal.values));
  const measuredFiber = eaten.flatMap(({ values }) =>
    "fiberG" in values && values.fiberG !== null ? [values.fiberG] : [],
  );
  const nextPending = plan?.meals.find((meal) => !log.eaten[meal.id]);
  const activeDish = capture
    ? plan?.meals.find(({ id }) => id === capture.meal)
    : undefined;
  // Lectura directa del diario: `update` re-renderiza tras cada escritura.
  const history = tab === "historial" ? { entries: listDietEntries(), meals: mealsLoggedByDate() } : null;
  const suggestion =
    dismissed || !plan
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

  const addWater = (ml: number) => update(() => addWaterServing(today, ml));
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

  const focusMeal = (id: MealId) => {
    const card = document.getElementById(`wl-meal-card-${id}`);
    card?.scrollIntoView?.({
      behavior: reduced ? "auto" : "smooth",
      block: "center",
    });
    card?.focus({ preventScroll: true });
  };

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
          <h1 className="wl-diet-title">{t("Nutrición")}</h1>
          <p className="wl-diet-subtitle">
            <span className="wl-diet-date">{dateLabel}</span>
            {heroDay != null && (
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
            {tab === "hoy" && (
              <>
                {motor.kind === "ready" &&
                  motor.day.unavailableContent?.includes("food-catalog") && (
                    <p role="status">{t(CONTENT_REVIEW_NOTICE)}</p>
                  )}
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
                <TodaySummary
                  consumed={consumed}
                  goal={goal}
                  menuKcal={plan?.total.kcal}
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
                  fmt={fmt}
                  // AWA-199: la meta de fibra vive dentro de la tarjeta de resumen.
                  extra={
                    fiberGoal !== undefined && (
                      <p className="wl-diet-meta">
                        {t("Meta de fibra: {fiber}", {
                          fiber: grams(fiberGoal),
                        })}
                        {measuredFiber.length > 0 && (
                          <>
                            {" "}
                            ·{" "}
                            {t("Fibra registrada: {fiber}", {
                              fiber: grams(
                                measuredFiber.reduce(
                                  (total, value) => total + value,
                                  0,
                                ),
                              ),
                            })}
                          </>
                        )}
                      </p>
                    )
                  }
                />
                <QuickActions
                  online={online}
                  photoDisabled={!nextPending}
                  onPhoto={() =>
                    nextPending &&
                    openCapture(
                      nextPending.id,
                      log.pending[nextPending.id] ? "review" : "capture",
                    )
                  }
                  onManual={() =>
                    nextPending && openCapture(nextPending.id, "manual")
                  }
                  onWater={() => addWater(250)}
                  onWaterMenu={() => setWaterMenu(true)}
                  {...(medicationAccess.canManage ? { onSupplement: () => setSupplementOpen(true) } : {})}
                />
                {!nextPending && plan && (
                  <p className="wl-diet-meta" role="status">
                    {t(
                      "Ya registraste las 4 comidas de hoy. Puedes corregirlas en Historial.",
                    )}
                  </p>
                )}
                {suggestion && (
                  <VitaSuggestion
                    suggestion={suggestion}
                    fmt={fmt}
                    onAccept={() =>
                      suggestion.kind === "protein"
                        ? focusMeal(suggestion.meal)
                        : addWater(250)
                    }
                    onDismiss={() => {
                      dismissSuggestion(todayIso);
                      setDismissed(true);
                    }}
                  />
                )}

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
                  {eaten.length > 0 && (
                    <p className="wl-diet-meta">
                      {energy(consumed.kcal)} · {macros(consumed)}
                    </p>
                  )}
                  {plan?.meals.map((meal) => (
                    <TodayMealCard
                      key={meal.id}
                      meal={meal}
                      entry={log.eaten[meal.id]}
                      hasDraft={Boolean(log.pending[meal.id])}
                      celebrate={celebrated === meal.id}
                      next={nextPending?.id === meal.id}
                      note={
                        meal.id === "dinner" &&
                        (lighterDinner || localEffects?.nutrition.earlierDinner)
                          ? t(EFFECT_COPY.dinner)
                          : undefined
                      }
                      online={online}
                      fmt={fmt}
                      onEat={() =>
                        recordMeal(meal.id, meal.option, {
                          kcal: meal.kcal,
                          proteinG: meal.proteinG,
                          carbsG: meal.carbsG,
                          fatG: meal.fatG,
                        })
                      }
                      onPhoto={() => openCapture(meal.id)}
                    />
                  ))}
                </section>
                {/* P2 · 01: el agua se suma desde +250 ml; su detalle va tras las comidas. */}
                <WaterCard
                  waterMl={log.waterMl}
                  goalMl={waterGoal}
                  menuOpen={waterMenu}
                  onMenuOpenChange={setWaterMenu}
                  onAdd={addWater}
                  fmt={fmt}
                />
              </>
            )}

            {tab === "plan" &&
              (showAssignedPlan && assigned ? (
                <NutritionPlanTab
                  plan={assigned.plan}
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

            {tab === "historial" && history && (
              <HistoryTab
                today={today}
                startDate={home.plan.startDate}
                entries={history.entries}
                meals={history.meals}
                fmt={fmt}
                onDelete={(entry: DietEntry) => {
                  let removed: DietEntry | null = null;
                  update(() => {
                    removed = deleteDietMeal(entry.date, entry.id, demo);
                  });
                  return removed;
                }}
                onUndo={(entry) => update(() => restoreDietMeal(entry, demo))}
                onEdit={(entry, values: PhotoEstimate) =>
                  update(() => updateDietMeal(entry.date, entry.id, values))
                }
              />
            )}
          </motion.div>
          {/* Pase 2: el aviso legal va al pie como nota; no ocupa el primer pliegue. */}
          <WellnessGuidance kind="diet" className="wl-diet-notice" />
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
      {medicationAccess.owner && medicationAccess.canManage && (
        <SupplementRegisterSheet
          isOpen={supplementOpen}
          owner={medicationAccess.owner}
          onDismiss={() => setSupplementOpen(false)}
          onSaved={() => {
            setSupplementOpen(false);
            showToast(t("Suplemento guardado"), "ok");
            void queryClient.invalidateQueries({ queryKey: ["medications", "workspace", medicationAccess.owner] });
          }}
        />
      )}
      <HomeDock current="wellness-diet" vitaExpanded={vita.expanded} onVita={askVita} />
      <VitaEntry
        module="diet"
        composer={false}
        summary={{
          day: displayDay ?? undefined,
          kcalGoal:
            targets?.kcal ??
            (legacyPlan ? Math.round(home.plan.kcal) : undefined),
          kcalLogged: Math.round(consumed.kcal),
          mealsLogged: eaten.length,
          mealsTotal: MEAL_IDS.length,
          simplified: plan ? simplified : undefined,
          vegetarian: plan ? prefs.vegetarian : undefined,
        }}
      />
    </Screen>
  );
}
