import { CompletionCheck } from "../components/CompletionCheck";
import { ModuleHeading } from "../../../components/shell/ModuleHeading";
import { PerlaOrb } from "../../../components/brand/PerlaOrb";
import { VitaPearl } from "../../../components/brand/vita-pearl/VitaPearl";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { IonButton, IonIcon, IonInput, IonSpinner } from "@ionic/react";
import {
  alertCircleOutline,
  checkmark,
  chevronForward,
  ellipseOutline,
  fitnessOutline,
  flagOutline,
  flashOutline,
  leafOutline,
  listOutline,
  lockClosedOutline,
  moonOutline,
  pieChartOutline,
  resizeOutline,
  walkOutline,
} from "ionicons/icons";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { formatLocalizedDate } from "../../../utils/dates";
import {
  formatWellnessMeasurement,
  loadUnitPrefs,
  parseWellnessMeasurement,
} from "../vitals/unit-prefs";
import type { UnitPrefs } from "../vitals/unit-prefs";
import { parseNumberInput, RANGES } from "../domain/draft";
import { closeDayPrefill, readExerciseCheckin } from "../exercise/exercise-checkin";
import {
  loadPlanSnapshot,
  localISODate,
  parseLocalDate,
  planDay,
} from "../state/wellness-home-store";
import {
  checkinHistory,
  closeDayScope,
  checkinOwner,
  loadCheckins,
  saveCheckin,
  subscribeCheckins,
  syncMotorCheckins,
} from "./checkin-store";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { MOTOR_DAY_REFRESH, useMotorDay } from "../calendar/useMotorDay";
import { useWellnessOverview } from "../home/useWellnessOverview";
import { dailyEffects, shiftLocalDate } from "./close-day";
import {
  ADHERENCE_LABELS,
  ADHERENCE_LEVELS,
  ENERGY_LEVELS,
  prefillFromSteps,
  toggleSymptom,
  validateCloseDay,
} from "./close-day-form";
import type {
  AdherenceLevel,
  CloseDayDraft,
  CloseDayField,
} from "./close-day-form";
import { takeCloseDayFocus, type CloseDayFocus } from "./close-day-focus";
import { closeDaySummary } from "./close-day-summary";
import { closeDayHaptics } from "./close-day-haptics";
import {
  ChoiceGroup,
  PainStepper,
  SleepControl,
  SymptomChips,
} from "./CloseDayControls";
import { BodyMeasuresSheet } from "./BodyMeasuresSheet";
import { CloseDaySummary } from "./CloseDaySummary";
import "./wellness-close-day.css";
import { VitaEntry } from "../vita";
import { recordPilotEvent } from "../analytics/pilot-analytics";

/** Medidas opcionales: se escriben en las unidades del perfil y se guardan en métrico. */
const MEASURES = [
  {
    name: "weightKg",
    label: "Peso (kg, opcional)",
    usLabel: "Peso (lb, opcional)",
    unit: "kilogram",
    ...RANGES.weightKg,
  },
  {
    name: "waistCm",
    label: "Cintura (cm, opcional)",
    usLabel: "Cintura (in, opcional)",
    unit: "centimeter",
    ...RANGES.waistCm,
  },
] as const;
type Measure = (typeof MEASURES)[number]["name"];
const DECIMAL = /^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;

const ERROR_COPY: Record<Exclude<CloseDayField, Measure>, string> = {
  sleepHours: "Indica cuántas horas dormiste.",
  energy: "Elige tu nivel de energía.",
  pain: "Indica tu nivel de dolor. 0 es sin dolor.",
  adherence: "Indica cuánto seguiste tu plan.",
  exercised: "Indica si hiciste ejercicio.",
};
const REQUIRED_COUNT = Object.keys(ERROR_COPY).length;

export function WellnessCloseDay() {
  const { user, navigate } = useApp();
  const { t, lang } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const owner = checkinOwner(user);
  const prefs = loadUnitPrefs(owner, lang);
  const [legacyDate] = useState(() => localISODate(new Date()));
  const motor = useMotorDay();
  const overview = useWellnessOverview(user?.nombre ?? "");
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const account = motorPlanUserId();
  const personId = remote?.personId;
  const { scope, date, key } = closeDayScope(motor, user, legacyDate, account);
  const [records, setRecords] = useState(() => ({
    scope,
    values: scope ? loadCheckins(scope) : {},
  }));
  const record = scope ? (records.scope === scope ? records.values : loadCheckins(scope))[key] : undefined;
  const serverRecorded = remote?.logStatus === "recorded";
  const canSubmit = Boolean(scope);
  const [draft, setDraft] = useState<CloseDayDraft>({
    symptoms: [],
    none: false,
  });
  const [values, setValues] = useState<
    Partial<Record<Measure, { raw: string; prefs: UnitPrefs }>>
  >({});
  const closeDayFocus = useRef<CloseDayFocus>(null);
  const symptomHeading = useRef<HTMLHeadingElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [saveError, setSaveError] = useState<string>();
  const [justSaved, setJustSaved] = useState<string>();
  const saveIdentity = JSON.stringify([scope, key]);
  const [saving, setSaving] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const issue = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const measureInputs = useRef<
    Partial<Record<Measure, HTMLIonInputElement | null>>
  >({});
  const pendingFocus = useRef<CloseDayField | null>(null);
  // AWA-216: Logro solo para el cierre que esta acción acaba de crear, una vez.
  const celebration = useRef<string | null>(null);
  // La suscripción puede ver el cierre antes de que termine este guardado.
  // Mostramos la confirmación una vez que también esté listo su estado visual.
  const saved = !saving && (Boolean(record) || serverRecorded);
  const attempted = failedAttempts > 0;

  useEffect(() => {
    if (!scope) return;
    const refresh = () => setRecords({ scope, values: loadCheckins(scope) });
    const unsubscribe = subscribeCheckins(scope, refresh);
    refresh();
    return unsubscribe;
  }, [scope]);

  // Lo que la persona contó en Ejercicio («¿Algo te molesta hoy?») llega
  // prellenado: dolor y síntomas viajan al Motor con este cierre.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || motor.kind === "loading" || !date || record || serverRecorded) return;
    prefilled.current = true;
    const prefill = closeDayPrefill(readExerciseCheckin(account, date, remote?.today));
    if (!prefill) return;
    setDraft((current) => current.pain === undefined && current.symptoms.length === 0 && !current.none
      ? { ...current, pain: prefill.pain, symptoms: prefill.symptoms } : current);
  }, [motor.kind, date, record, serverRecorded, account, remote?.today]);

  // AWA-247: «¿Cuánto seguiste tu plan?» y «¿Hiciste ejercicio?» llegan llenos
  // con los pasos del protocolo hechos hoy. Con cuenta de premios, los del
  // resumen del servidor (solo si es del mismo día; mientras carga, nada); sin
  // ella, los del dispositivo y solo para el día de hoy. Un campo que la
  // persona tocó no se vuelve a llenar; uno sin tocar se actualiza si cambian
  // los pasos con la vista abierta. Se guarda lo que está en pantalla.
  const rewards = overview.rewards;
  const stepsDone = rewards.account
    ? rewards.snapshot && rewards.snapshot.today.localDate === date
      ? Object.keys(rewards.snapshot.today.steps)
      : null
    : date && date === localISODate(new Date())
      ? overview.protocol.filter((step) => step.done).map((step) => step.id)
      : null;
  const stepsKey = stepsDone ? [...stepsDone].sort().join(",") : null;
  // Sin sesión de ejercicio hoy (pausa, descanso o catálogo en revisión) ese paso no resta.
  const exerciseAvailable = !(
    motor.kind === "ready" &&
    (motor.day.status.state === "paused" ||
      !motor.day.exercise ||
      Boolean(motor.day.unavailableContent?.includes("exercise-catalog")))
  );
  const touched = useRef<{ adherence?: boolean; exercised?: boolean }>({});
  const [prefilledSteps, setPrefilledSteps] = useState<{ adherence?: boolean; exercised?: boolean }>({});
  useEffect(() => {
    if (stepsKey === null || record || serverRecorded) return;
    const prefill = prefillFromSteps(stepsKey ? stepsKey.split(",") : [], exerciseAvailable);
    const fill = { adherence: !touched.current.adherence, exercised: !touched.current.exercised };
    if (!fill.adherence && !fill.exercised) return;
    // Un campo sin tocar refleja los pasos actuales: lleno o en blanco.
    setDraft((current) => ({
      ...current,
      ...(fill.adherence ? { adherence: prefill.adherence } : {}),
      ...(fill.exercised ? { exercised: prefill.exercised } : {}),
    }));
    setPrefilledSteps((current) => ({
      adherence: fill.adherence ? prefill.adherence !== undefined : current.adherence,
      exercised: fill.exercised ? prefill.exercised !== undefined : current.exercised,
    }));
  }, [stepsKey, exerciseAvailable, record, serverRecorded]);
  const choose = (field: "adherence" | "exercised") => {
    touched.current[field] = true;
    setPrefilledSteps((current) => ({ ...current, [field]: false }));
  };
  // AWA-238: cada pregunta llena y sin tocar dice de dónde sale y cómo
  // cambiarla; al elegir otra opción la marca desaparece.
  const prefillNote = {
    adherence: prefilledSteps.adherence
      ? t("Según los pasos de tu plan que hiciste hoy. Toca otra opción si no fue así.")
      : undefined,
    exercised: prefilledSteps.exercised
      ? t("Según el ejercicio que registraste hoy. Toca otra opción si no fue así.")
      : undefined,
  };

  useEffect(() => {
    const hint = takeCloseDayFocus();
    if (hint) closeDayFocus.current = hint;
  }, []);

  useEffect(() => {
    if (saved || motor.kind === "ready" && remote?.status.state === "paused") {
      closeDayFocus.current = null;
      return;
    }
    if (!canSubmit || !closeDayFocus.current) return;
    const hint = closeDayFocus.current;
    closeDayFocus.current = null;
    if (hint === "weight") {
      setSheetOpen(true);
    } else {
      const heading = symptomHeading.current;
      heading?.scrollIntoView?.({ block: "center" });
      heading?.focus({ preventScroll: true });
    }
  }, [canSubmit, motor.kind, remote?.status.state, saved]);

  useEffect(() => {
    if (saved) title.current?.focus();
  }, [saved]);

  useEffect(() => {
    if (saveError) issue.current?.focus();
  }, [saveError]);

  // Tras un intento fallido: el primer pendiente se desplaza a vista y recibe foco.
  useEffect(() => {
    const field = pendingFocus.current;
    if (
      !failedAttempts ||
      !field ||
      field === "weightKg" ||
      field === "waistCm"
    )
      return;
    pendingFocus.current = null;
    const target = form.current?.querySelector<HTMLElement>(
      `[data-field="${field}"]`,
    );
    target?.scrollIntoView?.({
      block: "center",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    target?.focus({ preventScroll: true });
  }, [failedAttempts, reducedMotion]);

  const parsed = MEASURES.map((field) => {
    const entry = values[field.name];
    const raw = entry?.raw.trim();
    if (!entry || !raw || !DECIMAL.test(raw)) return null;
    const value = parseNumberInput(raw);
    return value === null
      ? null
      : parseWellnessMeasurement(value, field.unit, entry.prefs);
  });
  const measureInvalid = MEASURES.map((field, index) => {
    if (!values[field.name]?.raw.trim()) return false;
    const value = parsed[index];
    return value === null || value < field.min || value > field.max;
  });
  const validation = validateCloseDay(draft, {
    weightKg: parsed[0],
    waistCm: parsed[1],
    invalid: { weightKg: measureInvalid[0], waistCm: measureInvalid[1] },
  });
  const errors = new Set(attempted && !validation.ok ? validation.errors : []);
  const answered = validation.ok
    ? REQUIRED_COUNT
    : REQUIRED_COUNT - validation.errors.filter((field) => field in ERROR_COPY).length;
  const progressText = t("{done} de {total} preguntas respondidas", {
    done: String(answered),
    total: String(REQUIRED_COUNT),
  });
  const fieldError = (field: Exclude<CloseDayField, Measure>) =>
    errors.has(field) ? t(ERROR_COPY[field]) : undefined;
  const update = (patch: Partial<CloseDayDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  function focusFirstMeasure() {
    const index = measureInvalid.findIndex(Boolean);
    if (index >= 0)
      void measureInputs.current[MEASURES[index].name]?.setFocus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || saved || !scope || (account && motorPlanUserId() !== account))
      return;
    setSaveError(undefined);
    if (!validation.ok) {
      const [first] = validation.errors;
      pendingFocus.current = first;
      // Un opcional inválido vive en la hoja: se reabre y se enfoca el campo.
      if (first === "weightKg" || first === "waistCm") setSheetOpen(true);
      closeDayHaptics.error();
      setFailedAttempts((count) => count + 1);
      return;
    }
    const { input } = validation;
    setSaving(true);
    // Si otra pestaña ya lo guardó, `saveCheckin` devuelve ese cierre: no es un logro de ahora.
    const created = !loadCheckins(scope)[key];
    try {
      await saveCheckin(
        scope,
        date,
        input,
        new Date(),
        remote?.today,
        personId,
      );
      closeDayHaptics.success();
      // AWA-170: el cierre del día y sus medidas opcionales, una vez por fecha local.
      recordPilotEvent({ name: "protocolo_completado" }, `protocolo:${date}`);
      if (input.weightKg !== null)
        recordPilotEvent(
          {
            name: "medicion_registrada",
            properties: { tipo: "weight", origen: "manual" },
          },
          `medicion:cierre:${date}:weight`,
        );
      if (input.waistCm !== null)
        recordPilotEvent(
          {
            name: "medicion_registrada",
            properties: { tipo: "waist", origen: "manual" },
          },
          `medicion:cierre:${date}:waist`,
        );
      celebration.current = created ? saveIdentity : null;
      setJustSaved(saveIdentity);
      setRecords({ scope, values: loadCheckins(scope) });
      if (account) void syncMotorCheckins(account);
    } catch (error) {
      closeDayHaptics.error();
      setSaveError(
        error instanceof RangeError
          ? "Revisa la fecha del dispositivo. No puedes cerrar un día futuro."
          : "No se pudo guardar el cierre. Inténtalo de nuevo.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Se consulta al quedar viva la Perla del cierre; el conflicto no se celebra.
  const claimCelebration = () => {
    if (
      celebration.current !== saveIdentity ||
      justSaved !== saveIdentity ||
      record?.status === "conflict"
    )
      return false;
    celebration.current = null;
    return true;
  };

  const tomorrow = shiftLocalDate(date, 1);
  const startDate = loadPlanSnapshot()?.startDate ?? date;
  const effects =
    record && motor.kind === "legacy"
      ? dailyEffects(
          tomorrow,
          checkinHistory(owner),
          planDay(startDate, parseLocalDate(tomorrow) ?? undefined),
        )
      : null;
  const summary = closeDaySummary(new Date(), motor, overview);
  const formattedDate = formatLocalizedDate(date, lang);
  const measureSummary = MEASURES.flatMap((field, index) => {
    const metric = parsed[index];
    return metric !== null && !measureInvalid[index]
      ? [formatWellnessMeasurement(metric, field.unit, lang, prefs)]
      : [];
  }).join(" · ");
  const adherenceDetails = {
    all: { icon: flagOutline, hint: t("Todo lo previsto") },
    most: { icon: pieChartOutline, hint: t("La mayor parte") },
    little: { icon: ellipseOutline, hint: t("Una parte") },
  };
  const adherenceOptions = (Object.keys(ADHERENCE_LEVELS) as AdherenceLevel[]).map(
    (level) => ({ value: level, label: t(ADHERENCE_LABELS[level]), ...adherenceDetails[level] }),
  );
  const energyOptions = ENERGY_LEVELS.map((level) => ({
    value: String(level),
    label: t("Energía {value} de 5", { value: String(level) }),
    content: (
      <>
        <span className="wc-energy-level" aria-hidden="true">
          <IonIcon icon={checkmark} className="wc-energy-check" />
          <span className="wc-bar" data-level={level} data-on={draft.energy !== undefined && level <= draft.energy ? "true" : undefined} />
          <span>{level}</span>
        </span>
        <span className="wc-sr">
          {t("Energía {value} de 5", { value: String(level) })}
        </span>
      </>
    ),
  }));

  const fresh = justSaved === saveIdentity && record?.status !== "conflict";
  const statusMessage =
    record?.status === "conflict"
      ? t("Se conservó el cierre que ya estaba registrado en el servidor.")
      : (record?.serverDay !== undefined && record.status === "synced") || serverRecorded
        ? t("Cierre sincronizado.")
        : record?.serverDay === undefined
          ? t("Cierre guardado en este dispositivo.")
          : t("Guardado en este dispositivo. Se sincronizará al volver la conexión.");

  return (
    <Screen className={reducedMotion ? "wc-screen wc-reduced-motion" : "wc-screen"}>
      <Scroll className="wc-scroll">
        {!saved && (
          <header className="wc-hero">
            <div className="wc-hero-head">
              <div className="wc-hero-copy">
                {canSubmit && <time className="wc-date" dateTime={date}>{formattedDate}</time>}
                <h1 className="wc-title"><ModuleHeading module="close-day">{t("Cerrar el día")}</ModuleHeading></h1>
                {canSubmit && <p>{t("Un momento para ti.")}</p>}
              </div>
              {canSubmit && (
                <span className="wc-pearl wc-hero-pearl" aria-hidden="true">
                  <VitaPearl
                    variant="home"
                    expression="caring"
                    reducedMotion={reducedMotion}
                    fallback={<PerlaOrb size="sm" calm />}
                  />
                </span>
              )}
            </div>
            {canSubmit && (
              <div className="wc-progress">
                <span className="wc-progress-text">{progressText}</span>
                <div
                  className="wc-progress-track"
                  role="progressbar"
                  aria-label={t("Progreso del cierre")}
                  aria-valuemin={0}
                  aria-valuemax={REQUIRED_COUNT}
                  aria-valuenow={answered}
                  aria-valuetext={progressText}
                >
                  {Array.from({ length: REQUIRED_COUNT }, (_, index) => (
                    <span key={index} data-filled={index < answered} />
                  ))}
                </div>
              </div>
            )}
          </header>
        )}
        {!canSubmit ? (
          <section className="wc-field wc-unavailable">
            {motor.kind === "loading" ? (
              <IonSpinner name="crescent" aria-hidden="true" />
            ) : (
              <IonIcon icon={motor.kind === "locked" ? lockClosedOutline : alertCircleOutline} aria-hidden="true" />
            )}
            <p role="status">
              {motor.kind === "locked"
                ? t("Plan bloqueado")
                : motor.kind === "loading"
                  ? t("Consultando el plan…")
                  : motor.kind === "unlinked"
                    ? t("Tu cuenta no tiene un plan vinculado.")
                    : t("Día del plan no disponible")}
            </p>
            {motor.kind === "error" && (
              <IonButton className="wc-secondary" onClick={() => window.dispatchEvent(new Event(MOTOR_DAY_REFRESH))}>
                {t("Reintentar")}
              </IonButton>
            )}
            {motor.kind !== "loading" && motor.kind !== "error" && (
              <IonButton className="wc-secondary" onClick={() => navigate("home")}>
                {t("Volver al inicio")}
              </IonButton>
            )}
          </section>
        ) : saved ? (
          <section className={`wc-done${fresh ? " wc-fresh" : ""}`}>
            <header className="wc-hero wc-done-hero">
              <div className="wc-saved-mark" aria-hidden="true">
                <span className="wc-buddy wc-pearl">
                  <VitaPearl
                    key={record?.status === "conflict" ? "conflict" : "saved"}
                    variant="home"
                    ambient
                    expression="rest"
                    reducedMotion={reducedMotion}
                    claimCelebration={claimCelebration}
                    fallback={<PerlaOrb size="sm" calm />}
                  />
                </span>
                <CompletionCheck animate={fresh && !reducedMotion} />
              </div>
              <time className="wc-date" dateTime={date}>{formattedDate}</time>
              <h1 className="wc-title" ref={title} tabIndex={-1}><ModuleHeading module="close-day">{t("Día cerrado")}</ModuleHeading></h1>
              <p className="wc-status" role="status">{statusMessage}</p>
            </header>
            <CloseDaySummary data={summary} />
            {effects && (
              <section className="wc-field wc-tomorrow">
                <h2>{t("Tu plan para mañana")}</h2>
                {effects.messages.length ? (
                  <ul className="wc-effects">
                    {effects.messages.map((message) => (
                      <li key={message}>{t(message)}</li>
                    ))}
                  </ul>
                ) : (
                  <p>{t("Tu plan de mañana sigue igual.")}</p>
                )}
              </section>
            )}
            <IonButton expand="block" className="wc-submit" onClick={() => navigate("home")}>
              {t("Volver al inicio")}
            </IonButton>
          </section>
        ) : (
          <form id="wc-form" ref={form} className="wc-form" aria-labelledby="wc-form-title" noValidate onSubmit={submit}>
            <h2 id="wc-form-title" className="wc-sr">{t("Registro de hoy")}</h2>
            {motor.kind === "ready" && motor.stale && (
              <p className="wc-notice" role="status">
                <IonIcon icon={alertCircleOutline} aria-hidden="true" />
                {t("Puedes guardar aquí. El cierre se sincronizará cuando vuelva la conexión.")}
              </p>
            )}
            <SleepControl
              value={draft.sleepHours}
              error={fieldError("sleepHours")}
              onChange={(sleepHours) => update({ sleepHours })}
            />
            <ChoiceGroup
              field="energy"
              label={t("Energía")}
              icon={flashOutline}
              className="wc-energy"
              options={energyOptions}
              value={draft.energy === undefined ? undefined : String(draft.energy)}
              display={
                draft.energy === undefined
                  ? t("Sin registrar")
                  : t("{value}/5", { value: String(draft.energy) })
              }
              error={fieldError("energy")}
              onChange={(value) => update({ energy: Number(value) })}
            />
            <PainStepper
              value={draft.pain}
              error={fieldError("pain")}
              onChange={(pain) => update({ pain })}
            />
            <SymptomChips
              headingRef={symptomHeading}
              selection={draft}
              onToggle={(choice) =>
                setDraft((current) => ({
                  ...current,
                  ...toggleSymptom(current, choice),
                }))
              }
            />
            <ChoiceGroup
              field="adherence"
              label={t("¿Cuánto seguiste tu plan?")}
              icon={listOutline}
              className="wc-tiles"
              options={adherenceOptions}
              value={draft.adherence}
              prefill={prefillNote.adherence}
              error={fieldError("adherence")}
              onChange={(adherence) => {
                choose("adherence");
                update({ adherence });
              }}
            />
            <ChoiceGroup
              field="exercised"
              label={t("¿Hiciste ejercicio hoy?")}
              icon={fitnessOutline}
              className="wc-tiles"
              options={[
                { value: "yes", label: t("Sí"), icon: walkOutline, hint: t("Hice ejercicio") },
                { value: "no", label: t("No"), icon: leafOutline, hint: t("Día sin ejercicio") },
              ]}
              value={
                draft.exercised === undefined
                  ? undefined
                  : draft.exercised
                    ? "yes"
                    : "no"
              }
              error={fieldError("exercised")}
              prefill={prefillNote.exercised}
              onChange={(value) => {
                choose("exercised");
                update({ exercised: value === "yes" });
              }}
            />
            <IonButton fill="clear" className="wc-measures" onClick={() => setSheetOpen(true)}>
              <IonIcon icon={resizeOutline} aria-hidden="true" />
              <span className="wc-measures-label">{t("Peso y cintura")}</span>
              <span className="wc-measures-value">
                {measureSummary || t("Opcional")}
              </span>
              <IonIcon icon={chevronForward} aria-hidden="true" />
            </IonButton>
          </form>
        )}
      </Scroll>
      {/* AWA-199: pie en flujo, fuera del scroller: nunca tapa el formulario
          (antes sticky; WebKit lo desplazaba con el padding del scroller). */}
      {canSubmit && !saved && (
        <div className="wc-footer">
          {(saveError || (attempted && !validation.ok)) && (
            <p
              ref={issue}
              id="wc-error"
              tabIndex={-1}
              role="alert"
              className="wc-error"
            >
              {t(
                saveError ??
                  "Revisa los valores marcados antes de cerrar el día.",
              )}
            </p>
          )}
          <IonButton
            type="submit"
            form="wc-form"
            expand="block"
            className="wc-submit"
            disabled={saving}
            onPointerDown={() => closeDayHaptics.press()}
          >
            {saving ? <IonSpinner slot="start" name="crescent" aria-hidden="true" /> : <IonIcon slot="start" icon={moonOutline} aria-hidden="true" />}
            <span role={saving ? "status" : undefined}>{saving ? t("Guardando…") : t("Guardar y cerrar el día")}</span>
          </IonButton>
        </div>
      )}
      <BodyMeasuresSheet
        open={sheetOpen && canSubmit && !saved}
        reducedMotion={reducedMotion}
        onClose={() => setSheetOpen(false)}
        onPresented={() => {
          if (attempted) focusFirstMeasure();
        }}
      >
        {MEASURES.map((field, index) => {
          const entry = values[field.name];
          const metric = parsed[index];
          const value =
            entry && entry.prefs.weight !== prefs.weight && metric !== null
              ? formatWellnessMeasurement(metric, field.unit, lang, prefs, {
                  withUnit: false,
                })
              : (entry?.raw ?? "");
          const min = formatWellnessMeasurement(
            field.min,
            field.unit,
            lang,
            prefs,
            { rounding: "ceil" },
          );
          const max = formatWellnessMeasurement(
            field.max,
            field.unit,
            lang,
            prefs,
            { rounding: "floor" },
          );
          return (
            <IonInput
              key={field.name}
              ref={(element) => {
                measureInputs.current[field.name] = element;
              }}
              name={field.name}
              data-vita-draft={field.name === "weightKg" ? "weight" : undefined}
              type="text"
              inputmode="decimal"
              enterkeyhint={index === 0 ? "next" : "done"}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                const next = MEASURES[index + 1];
                if (next) void measureInputs.current[next.name]?.setFocus();
                else setSheetOpen(false);
              }}
              label={t(prefs.weight === "lb" ? field.usLabel : field.label)}
              labelPlacement="stacked"
              fill="outline"
              value={value}
              className={
                attempted && measureInvalid[index]
                  ? "ion-invalid ion-touched"
                  : undefined
              }
              errorText={t("Ingresa un valor entre {min} y {max}.", {
                min,
                max,
              })}
              onIonInput={(event) =>
                setValues((current) => ({
                  ...current,
                  [field.name]: { raw: event.detail.value ?? "", prefs },
                }))
              }
            />
          );
        })}
      </BodyMeasuresSheet>
      <VitaEntry module="close-day" summary={{ closedToday: saved }} />
    </Screen>
  );
}
