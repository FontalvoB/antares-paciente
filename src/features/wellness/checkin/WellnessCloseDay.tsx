import { CompletionCheck } from "../components/CompletionCheck";
import { PerlaOrb } from "../../../components/brand/PerlaOrb";
import { VitaPearl } from "../../../components/brand/vita-pearl/VitaPearl";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { IonButton, IonIcon, IonInput } from "@ionic/react";
import { chevronForward, flashOutline } from "ionicons/icons";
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
import { useMotorDay } from "../calendar/useMotorDay";
import { useWellnessOverview } from "../home/useWellnessOverview";
import { dailyEffects, shiftLocalDate } from "./close-day";
import {
  ADHERENCE_LABELS,
  ADHERENCE_LEVELS,
  ENERGY_LEVELS,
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
import { CloseDaySummary, StreakLine } from "./CloseDaySummary";
import "../protocol/wellness-protocol.css";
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
  const symptomHeading = useRef<HTMLLegendElement>(null);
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
  const saved = Boolean(record) || serverRecorded;
  const attempted = failedAttempts > 0;

  useEffect(() => {
    if (!scope) return;
    const refresh = () => setRecords({ scope, values: loadCheckins(scope) });
    const unsubscribe = subscribeCheckins(scope, refresh);
    refresh();
    return unsubscribe;
  }, [scope]);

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
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target?.scrollIntoView?.({
      block: "center",
      behavior: reduce ? "auto" : "smooth",
    });
    target?.focus({ preventScroll: true });
  }, [failedAttempts]);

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
  const adherenceOptions = (
    Object.keys(ADHERENCE_LEVELS) as AdherenceLevel[]
  ).map((level) => ({ value: level, label: t(ADHERENCE_LABELS[level]) }));
  const energyOptions = ENERGY_LEVELS.map((level) => ({
    value: String(level),
    label: t("Energía {value} de 5", { value: String(level) }),
    content: (
      <>
        <span className="wc-bar" data-level={level} data-on={draft.energy !== undefined && level <= draft.energy ? "true" : undefined} aria-hidden="true" />
        <span className="wc-sr">
          {t("Energía {value} de 5", { value: String(level) })}
        </span>
      </>
    ),
  }));

  return (
    <Screen>
      <Scroll className="wp-scroll wc-scroll">
        <header className="wp-hero wc-hero">
          <h1 className="wp-title" ref={title} tabIndex={-1}>
            {saved ? t("Día cerrado") : t("Cerrar el día")}
          </h1>
          {canSubmit && (
            <p className="wc-date">
              <time dateTime={date}>{formattedDate}</time>
              {!saved && <> · {t("Menos de 1 minuto")}</>}
            </p>
          )}
          {/* AWA-216 · Acompaña: presencia serena de Vita mientras se registra. Decorativa. */}
          {canSubmit && !saved && (
            <span className="wc-pearl wc-hero-pearl" aria-hidden="true">
              <VitaPearl
                variant="home"
                expression="caring"
                reducedMotion={reducedMotion}
                fallback={<PerlaOrb size="sm" calm />}
              />
            </span>
          )}
        </header>
        {!canSubmit ? (
          <p role="status">
            {t(
              motor.kind === "locked"
                ? "Plan bloqueado"
                : motor.kind === "loading"
                  ? "Consultando el plan…"
                  : motor.kind === "unlinked"
                    ? "Tu cuenta no tiene un plan vinculado."
                    : "Día del plan no disponible",
            )}
          </p>
        ) : saved ? (
          <section
            className={`wp-card wc-card wc-done${justSaved === saveIdentity ? " wc-fresh" : ""}`}
          >
            <div className="wc-saved-mark" aria-hidden="true">
              {/* AWA-216 · Logro: una vez, al guardar un cierre nuevo; después, reposo. */}
              <span className="wc-buddy wc-pearl">
                <VitaPearl
                  // Si la sincronización revela un conflicto, se vuelve a montar:
                  // corta un logro en curso y ya no lo reclama.
                  key={record?.status === "conflict" ? "conflict" : "saved"}
                  variant="home"
                  expression="rest"
                  reducedMotion={reducedMotion}
                  claimCelebration={claimCelebration}
                  fallback={<PerlaOrb size="sm" calm />}
                />
              </span>
              <CompletionCheck animate={justSaved === saveIdentity} />
            </div>
            <p className="wc-status" role="status">
              {record?.status === "conflict"
                ? t(
                    "Se conservó el cierre que ya estaba registrado en el servidor.",
                  )
                : (record?.serverDay !== undefined &&
                      record.status === "synced") ||
                    serverRecorded
                  ? t("Cierre sincronizado.")
                  : record?.serverDay === undefined
                    ? t("Cierre guardado en este dispositivo.")
                    : t(
                        "Guardado en este dispositivo. Se sincronizará al volver la conexión.",
                      )}
            </p>
            <CloseDaySummary data={summary} />
            {effects && (
              <>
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
              </>
            )}
            <IonButton expand="block" onClick={() => navigate("home")}>
              {t("Volver al inicio")}
            </IonButton>
          </section>
        ) : (
          <form id="wc-form" ref={form} className="wc-form" aria-labelledby="wc-form-title" noValidate onSubmit={submit}>
            <h2 id="wc-form-title" className="wc-sr">{t("Registro de hoy")}</h2>
            <SleepControl
              value={draft.sleepHours}
              error={fieldError("sleepHours")}
              onChange={(sleepHours) => update({ sleepHours })}
            />
            <div className="wc-pair">
              <ChoiceGroup
                field="energy"
                label={t("Energía")}
                icon={flashOutline}
                className="wc-energy"
                options={energyOptions}
                value={
                  draft.energy === undefined ? undefined : String(draft.energy)
                }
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
            </div>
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
              className="wc-segmented"
              options={adherenceOptions}
              value={draft.adherence}
              error={fieldError("adherence")}
              onChange={(adherence) => update({ adherence })}
            />
            <ChoiceGroup
              field="exercised"
              label={t("¿Hiciste ejercicio hoy?")}
              className="wc-segmented"
              options={[
                { value: "yes", label: t("Sí") },
                { value: "no", label: t("No") },
              ]}
              value={
                draft.exercised === undefined
                  ? undefined
                  : draft.exercised
                    ? "yes"
                    : "no"
              }
              error={fieldError("exercised")}
              onChange={(value) => update({ exercised: value === "yes" })}
            />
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
          <div className="wc-footer-row">
            <StreakLine streak={summary.streak} />
            <IonButton
              fill="clear"
              className="wc-measures"
              onClick={() => setSheetOpen(true)}
            >
              <span>{t("Peso y cintura")}</span>
              <span className="wc-measures-value">
                {measureSummary || t("Opcional")}
              </span>
              <IonIcon icon={chevronForward} aria-hidden="true" />
            </IonButton>
          </div>
          <IonButton
            type="submit"
            form="wc-form"
            expand="block"
            className="wc-submit"
            disabled={saving}
            onPointerDown={() => closeDayHaptics.press()}
          >
            {saving ? t("Guardando…") : t("Guardar y cerrar el día")}
          </IonButton>
        </div>
      )}
      <BodyMeasuresSheet
        open={sheetOpen && canSubmit && !saved}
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
              type="text"
              inputmode="decimal"
              enterkeyhint={index === 0 ? "next" : "done"}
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
