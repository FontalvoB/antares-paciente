import { WellnessGuidance } from "../WellnessGuidance";
import { useEffect, useRef, useState } from "react";
import { IonButton, IonChip, IonIcon, IonInput, IonModal, IonProgressBar, IonSegment, IonSegmentButton, IonSpinner } from "@ionic/react";
import { cameraOutline, checkmarkCircle, waterOutline } from "ionicons/icons";
import { CameraCapture } from "../../../components/CameraCapture";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { analyzeFoodImage } from "../../../utils/foodAiApi";
import type { FoodAnalysisResult } from "../../../utils/foodAiApi";
import { getWellnessHomeData, localISODate } from "../state/wellness-home-store";
import { checkinHistory, checkinOwner } from "../checkin/checkin-store";
import { CONTENT_REVIEW_NOTICE, useMotorDay } from "../calendar/useMotorDay";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { submitProtocolStep } from "../protocol/protocol-rewards-api";
import { dailyEffects, EFFECT_COPY } from "../checkin/close-day";
import { buildDietDay, buildMotorDietDay, nextDish, sumMacros } from "./diet-plan";
import type { DietMacros } from "./diet-plan";
import {
  addWaterServing, logDietMeal, readDietDay, readDietPlanDetails,
  saveDishChoice, savePhotoDraft, setDietSimplified,
} from "./diet-store";
import type { PhotoDraft, PhotoEstimate } from "./diet-store";
import { FOODS, MEAL_IDS } from "./meal-catalog";
import type { FoodId, MealId } from "./meal-catalog";
import "../wellness.css";
import "../protocol/wellness-protocol.css";
import "../wellness-plan-surface.css";
import "./wellness-diet.css";
import { NutritionPlanTab } from "../../../components/nutrition/NutritionPlanTab";
import { useMyNutritionPlan, type UseMyNutritionPlanResult } from "../../../hooks/useMyNutritionPlan";
import { VitaEntry } from "../vita";

const PHOTO_FIELDS = {
  grams: "Porción (g)",
  kcal: "Energía (kcal)",
  proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)",
  fatG: "Grasas (g)",
  fiberG: "Fibra (g)",
} as const;

const EMPTY_PHOTO: PhotoDraft = { grams: "", kcal: "", proteinG: "", carbsG: "", fatG: "", fiberG: "" };
const PHOTO_KEYS = Object.keys(PHOTO_FIELDS) as (keyof PhotoDraft)[];

function draftFromAnalysis(analysis: FoodAnalysisResult): PhotoDraft | null {
  const { intake, summary, foods } = analysis;
  if (!intake && !summary) return null;
  const values = {
    kcal: intake?.calories ?? summary?.calories,
    proteinG: intake?.proteinG ?? summary?.protein,
    carbsG: intake?.carbsG ?? summary?.carbohydrates,
    fatG: intake?.fatG ?? summary?.fat,
    fiberG: intake?.fiberG ?? summary?.fiber,
    grams: foods.length && foods.every((food) => Number.isFinite(food.portion?.estimatedGrams))
      ? foods.reduce((total, food) => total + (food.portion?.estimatedGrams ?? 0), 0)
      : undefined,
  };
  const draft = { ...EMPTY_PHOTO };
  for (const key of PHOTO_KEYS) {
    const value = values[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      draft[key] = String(Math.round(value * 10) / 10);
    }
  }
  return draft;
}

function parsePhoto(draft: PhotoDraft): PhotoEstimate | null {
  const entries = PHOTO_KEYS.map((key) => {
    const raw = draft[key].trim().replace(",", ".");
    return [key, raw ? Number(raw) : null] as const;
  });
  for (const [key, value] of entries) {
    if (value === null && (key === "grams" || key === "fiberG")) continue;
    if (value === null || !Number.isFinite(value) || value < 0 || (key === "kcal" && value === 0)) return null;
  }
  return Object.fromEntries(entries) as unknown as PhotoEstimate;
}

type PhotoPhase = "capture" | "loading" | "review";

export function WellnessDiet() {
  const [today, setToday] = useState(() => new Date());
  const date = localISODate(today);
  useEffect(() => {
    const refresh = () => setToday(new Date());
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(refresh, Math.max(1, next.getTime() - now.getTime()));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);

  const account = motorPlanUserId();
  return account
    ? <AssignedDietDay key={account + date} account={account} today={today} />
    : <WellnessDietDay key={date} today={today} />;
}

function AssignedDietDay({ account, today }: { account: string; today: Date }) {
  const assigned = useMyNutritionPlan(account);
  return <WellnessDietDay today={today} assigned={assigned} />;
}

function WellnessDietDay({ today, assigned }: { today: Date; assigned?: UseMyNutritionPlanResult }) {
  const { user, showToast } = useApp();
  const { t, lang } = useI18n();
  const [view, setView] = useState<"plan" | "day">("plan");
  const showAssigned = Boolean(assigned?.plan && view === "plan");
  const home = getWellnessHomeData(user?.nombre ?? "", today);
  const motor = useMotorDay({ includeMenu: true });
  const targets = motor.kind === "ready" ? motor.day.nutrition : undefined;
  const displayDay = motor.kind === "ready" ? motor.day.today : motor.kind === "legacy" ? home.day : null;
  const heroDay = showAssigned ? assigned?.plan?.currentDay : displayDay;
  const legacy = motor.kind === "legacy";
  const serverMenu = motor.kind === "ready" ? motor.day.mealPlan : undefined;
  const lighterDinner = motor.kind === "ready" && motor.day.lighterDinner === true;
  const localPrefs = readDietPlanDetails();
  const prefs = serverMenu ?? localPrefs;
  const [log, setLog] = useState(() => readDietDay(today, home.plan.startDate));
  const [saveError, setSaveError] = useState(false);
  const [analysisError, setAnalysisError] = useState(false);
  const [activeMeal, setActiveMeal] = useState<MealId | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [phase, setPhase] = useState<PhotoPhase>("capture");
  const request = useRef(0);
  const modalTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => { request.current++; }, []);
  useEffect(() => {
    if (phase !== "capture") modalTitle.current?.focus();
  }, [phase]);

  const localEffects = legacy ? dailyEffects(localISODate(today), checkinHistory(checkinOwner(user)), home.day) : null;
  const autoSimple = serverMenu?.simplified ?? (legacy && (log.autoSimple || localEffects?.nutrition.simpleMenu === true));
  const simplified = autoSimple || (legacy && log.manualSimple);
  const legacyPlan = legacy ? buildDietDay({ ...home.plan, weightKg: localPrefs.weightKg },
    home.day, prefs, log.choices, simplified) : null;
  const plan = serverMenu && targets ? buildMotorDietDay(serverMenu, targets.kcal, log.choices) : legacyPlan;
  const waterGoal = targets?.waterMl ?? legacyPlan?.waterMl ?? null;
  const macroGoal = targets ?? legacyPlan?.total;
  const fiberGoal = targets?.fiberG ?? legacyPlan?.fiberG;
  const eaten = Object.values(log.eaten);
  const consumed = sumMacros(eaten.map((meal) => meal.values));
  const measuredFiber = eaten.flatMap(({ values }) =>
    "fiberG" in values && values.fiberG !== null ? [values.fiberG] : [],
  );
  const activeDish = plan?.meals.find(({ id }) => id === activeMeal);
  const draft = activeMeal ? log.pending[activeMeal] ?? EMPTY_PHOTO : EMPTY_PHOTO;
  const photo = parsePhoto(draft);
  const numbers = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 1 });
  const format = (value: number) => numbers.format(value);
  const energy = (value: number) => t("{value} kcal", { value: format(Math.round(value)) });
  const grams = (value: number) => t("{value} g", { value: format(value) });
  const macros = ({ proteinG, carbsG, fatG }: DietMacros) => t(
    "{protein} proteína · {carbs} carbohidratos · {fat} grasas",
    { protein: grams(proteinG), carbs: grams(carbsG), fat: grams(fatG) },
  );

  function update(action: () => void) {
    try {
      action();
      setLog(readDietDay(today, home.plan.startDate));
      setSaveError(false);
      return true;
    } catch {
      setSaveError(true);
      return false;
    }
  }

  function recordMeal(id: MealId, option: number, values: Parameters<typeof logDietMeal>[3]) {
    const account = motorPlanUserId();
    const saved = update(() => logDietMeal(today, id, option, values, !account));
    if (saved && account && motor.kind === "ready") {
      void submitProtocolStep(account, motor.day.todayLocalDate, "diet").catch(() => {
        showToast(t("No pudimos guardar el paso. Inténtalo de nuevo."), "warn");
      });
    }
    return saved;
  }

  function openPhoto(id: MealId) {
    setAnalysisError(false);
    setSaveError(false);
    setPhase(log.pending[id] ? "review" : "capture");
    setActiveMeal(id);
    setPhotoOpen(true);
  }

  function closePhoto() {
    request.current++;
    setPhotoOpen(false);
  }

  async function capture(id: MealId, blob: Blob, name: string) {
    const version = ++request.current;
    setPhase("loading");
    let estimate: PhotoDraft | null;
    try {
      estimate = draftFromAnalysis(await analyzeFoodImage(blob, name, lang));
    } catch {
      estimate = null;
    }
    if (version !== request.current) return;
    if (estimate) update(() => savePhotoDraft(today, id, estimate));
    setAnalysisError(!estimate);
    setPhase("review");
  }

  return (
    <Screen>
      <Scroll className="wp-scroll wl-diet-scroll">
        <header className="wp-hero wl-diet-hero">
          <div className="wp-hero-top">
            <p className="wl-diet-date">{today.toLocaleDateString(lang === "en" ? "en-US" : "es-CO", { weekday: "long", day: "numeric", month: "long" })}</p>
            {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
            <div>
              {heroDay != null && <p className="wp-eyebrow">{t("Día {day}", { day: format(heroDay) })}</p>}
              <h1 className="wp-title">{t("Dieta de hoy")}</h1>
            </div>
          </div>
        </header>

        <div className="wl-diet-body">
          <WellnessGuidance kind="diet" className="wl-diet-notice" />
          {assigned?.plan && <IonSegment value={view} aria-label={t("Nutrición")} onIonChange={event => setView(event.detail.value === "day" ? "day" : "plan")}>
            <IonSegmentButton value="plan">{t("Mi plan")}</IonSegmentButton>
            <IonSegmentButton value="day">{t("Registro diario")}</IonSegmentButton>
          </IonSegment>}
          {(showAssigned || assigned?.isLoading || (assigned?.error && !assigned.plan)) && assigned && (
            <NutritionPlanTab plan={assigned.plan} isLoading={assigned.isLoading} error={assigned.error}
              onRetry={() => void assigned.refetch()} fallbackRows={[]} locale={lang === "en" ? "en-US" : "es-CO"} />
          )}
          {!showAssigned && <>
          {motor.kind === "ready" && motor.day.unavailableContent?.includes("food-catalog") && (
            <p role="status">{t(CONTENT_REVIEW_NOTICE)}</p>
          )}
          <section className="wp-card wl-diet-summary">
            <h2>{t("Resumen del día")}</h2>
            {plan && <p className="wl-diet-energy"><small>{t("Energía del menú")}</small>{energy(plan.total.kcal)}</p>}
            {macroGoal && fiberGoal !== undefined ? (
              <>
                <p>{t("Meta diaria: {energy}", { energy: energy(targets?.kcal ?? home.plan.kcal) })}</p>
                <dl className="wl-diet-targets">
                  <div><dt>{t("Proteína")}</dt><dd>{grams(macroGoal.proteinG)}</dd></div>
                  <div><dt>{t("Carbohidratos")}</dt><dd>{grams(macroGoal.carbsG)}</dd></div>
                  <div><dt>{t("Grasas")}</dt><dd>{grams(macroGoal.fatG)}</dd></div>
                </dl>
                <p>{t("Meta de fibra: {fiber}", { fiber: grams(fiberGoal) })}</p>
              </>
            ) : (
              <p role="status">{motor.kind === "loading" ? t("Consultando el plan…")
                : motor.kind === "locked" ? t(motor.contentReview ? CONTENT_REVIEW_NOTICE : "Plan bloqueado")
                  : t("Día del plan no disponible")}</p>
            )}
            {motor.kind === "ready" && !plan && <p role="status">{t("Día del plan no disponible")}</p>}
            <div className="wl-diet-log" role="status">
              <strong>{t("{count} de 4 comidas registradas", { count: format(eaten.length) })}</strong>
              {eaten.length > 0 && <p>{energy(consumed.kcal)} · {macros(consumed)}</p>}
              {measuredFiber.length > 0 && (
                <p>{t("Fibra registrada: {fiber}", {
                  fiber: grams(measuredFiber.reduce((total, value) => total + value, 0)),
                })}</p>
              )}
            </div>
          </section>

          <section className="wp-card wl-diet-water">
            <h2><IonIcon icon={waterOutline} aria-hidden="true" /> {t("Agua de hoy")}</h2>
            {waterGoal !== null && (
              <>
                <p role="status">{t("{amount} de {goal} ml", {
                  amount: format(log.waterMl), goal: format(waterGoal),
                })}</p>
                <IonProgressBar
                  aria-label={t("Progreso de agua")}
                  value={waterGoal > 0 ? Math.min(1, log.waterMl / waterGoal) : 0}
                />
              </>
            )}
            <IonButton fill="outline" onClick={() => update(() => addWaterServing(today))}>
              {t("+250 ml")}
            </IonButton>
          </section>

          {(serverMenu || legacy) && <section className="wp-card">
            <h2>{t("Preferencias de alimentación")}</h2>
            <div className="wl-diet-preferences">
              <IonChip outline={!prefs.vegetarian}>
                {prefs.vegetarian ? t("Vegetariana") : t("Vegetariana: no")}
              </IonChip>
              <IonChip outline={!prefs.dairyFree}>
                {prefs.dairyFree ? t("Sin lácteos") : t("Sin lácteos: no")}
              </IonChip>
            </div>
            <button
              type="button"
              className={`wl-chip${simplified ? " is-selected" : ""}`}
              aria-pressed={simplified}
              disabled={!legacy || autoSimple}
              onClick={() => update(() => setDietSimplified(!log.manualSimple))}
            >
              {t("Modo simplificado")}
            </button>
            {simplified && (
              <p role="status">
                {(serverMenu?.simplified || localEffects?.nutrition.simpleMenu) ? t(EFFECT_COPY.simpleMenu) : log.autoSimple
                  ? t("El menú tiene menos opciones porque registraste menos del 60 % de las comidas en cada uno de los dos días anteriores.")
                  : t("El menú tiene menos opciones para que sea más fácil elegir.")}
              </p>
            )}
          </section>}

          {localEffects?.nutrition.blockCuts && (
            <p className="wp-card">{t(localEffects.messages.includes(EFFECT_COPY.dizziness) ? EFFECT_COPY.dizziness : EFFECT_COPY.hunger)}</p>
          )}
          {saveError && !activeMeal && <p role="alert">{t("No se pudo guardar el registro. Inténtalo de nuevo.")}</p>}

          {plan?.meals.map((meal) => {
            const entry = log.eaten[meal.id];
            const pending = log.pending[meal.id];
            const name = t(meal.label);
            const values = entry?.values ?? meal;
            const confirmedPhoto = entry && "grams" in entry.values ? entry.values : null;
            return (
              <section key={meal.id} className="wp-card wl-diet-meal" aria-labelledby={`wl-meal-${meal.id}`}>
                <div className="wl-diet-meal-head">
                  <h2 id={`wl-meal-${meal.id}`}>{name}</h2>
                  {entry && <span className="wp-done"><IonIcon icon={checkmarkCircle} aria-hidden="true" /> {t("Registrada")}</span>}
                </div>
                {meal.id === "dinner" && (lighterDinner || localEffects?.nutrition.earlierDinner) && <p>{t(EFFECT_COPY.dinner)}</p>}
                {confirmedPhoto ? (
                  <p>{t("Registro confirmado")}{confirmedPhoto.grams !== null && <> · {grams(confirmedPhoto.grams)}</>}</p>
                ) : (
                  <ul className="wl-diet-ingredients">
                    {meal.ingredients.map(({ id, name, grams: portion }) => (
                      <li key={id}><span>{name ? (lang === "en" ? name.en : name.es) : t(FOODS[id as FoodId][0])}</span><span>{grams(portion)}</span></li>
                    ))}
                  </ul>
                )}
                <p><strong>{energy(values.kcal)}</strong> · {macros(values)}</p>
                <div className="wl-diet-actions">
                  {!entry && (
                    <>
                      <IonButton onClick={() => recordMeal(meal.id, meal.option, {
                        kcal: meal.kcal, proteinG: meal.proteinG, carbsG: meal.carbsG, fatG: meal.fatG,
                      })}>
                        {t("Lo comí")}
                      </IonButton>
                      {meal.canSwap && (
                        <IonButton fill="outline" onClick={() => update(() => saveDishChoice(today, meal.id, nextDish(plan, meal.id)))}>
                          {t("Cambiar plato")}
                        </IonButton>
                      )}
                    </>
                  )}
                  <IonButton fill="clear" onClick={() => openPhoto(meal.id)}>
                    <IonIcon icon={cameraOutline} slot="start" aria-hidden="true" />
                    {pending ? t("Revisar registro") : t("Foto de comida")}
                  </IonButton>
                </div>
              </section>
            );
          })}
          </>}
        </div>
      </Scroll>

      <IonModal
        className="wl-diet-modal"
        isOpen={photoOpen}
        aria-label={t("Foto de comida")}
        onDidPresent={() => modalTitle.current?.focus()}
        onWillDismiss={() => { request.current++; }}
        onDidDismiss={() => {
          setPhotoOpen(false);
          setActiveMeal(null);
          setSaveError(false);
        }}
      >
        {plan && activeMeal && activeDish && (
          <div className="wl-diet-dialog">
            <h2 tabIndex={-1} ref={modalTitle}>
              {phase === "review" ? t("Revisar registro") : t("Foto de comida")} · {t(activeDish.label)}
            </h2>
            {phase === "capture" && (
              <CameraCapture
                onCapture={(blob, name) => void capture(activeMeal, blob, name)}
                onManual={() => setPhase("review")}
                onCancel={closePhoto}
              />
            )}
            {phase === "loading" && (
              <p role="status"><IonSpinner aria-hidden="true" /> {t("Analizando la foto…")}</p>
            )}
            {phase === "review" && (
              <>
                {analysisError && <p role="alert">{t("La foto no dio una estimación. Puedes ingresar los datos.")}</p>}
                <p>{t("Revisa y ajusta los valores antes de confirmar. El registro solo se aplica al confirmar.")}</p>
                <p>{t("La porción y la fibra son opcionales.")}</p>
                <div className="wl-diet-fields">
                  {PHOTO_KEYS.map((key) => (
                    <IonInput
                      key={key}
                      label={t(PHOTO_FIELDS[key])}
                      labelPlacement="stacked"
                      fill="outline"
                      inputmode="decimal"
                      required={key !== "grams" && key !== "fiberG"}
                      value={draft[key]}
                      onIonInput={(event) => update(() => savePhotoDraft(today, activeMeal, {
                        ...draft, [key]: event.detail.value ?? "",
                      }))}
                    />
                  ))}
                </div>
                <IonButton disabled={!photo} onClick={() => {
                  if (photo && recordMeal(activeMeal, activeDish.option, photo)) closePhoto();
                }}>
                  {t("Confirmar registro")}
                </IonButton>
                {log.pending[activeMeal] && (
                  <IonButton fill="clear" onClick={() => {
                    if (update(() => savePhotoDraft(today, activeMeal))) closePhoto();
                  }}>
                    {t("Descartar borrador")}
                  </IonButton>
                )}
              </>
            )}
            {saveError && <p role="alert">{t("No se pudo guardar el registro. Inténtalo de nuevo.")}</p>}
            <IonButton fill="clear" onClick={closePhoto}>{t("Cerrar")}</IonButton>
          </div>
        )}
      </IonModal>
      <VitaEntry
        module="diet"
        summary={{
          day: displayDay ?? undefined,
          kcalGoal: targets?.kcal ?? (legacyPlan ? Math.round(home.plan.kcal) : undefined),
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

