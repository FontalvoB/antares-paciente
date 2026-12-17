import {
  IonButton,
  IonCheckbox,
  IonIcon,
  IonRadio,
  IonRadioGroup,
} from "@ionic/react";
import {
  addOutline,
  batteryDead,
  batteryDeadOutline,
  checkmark,
  cloudyNight,
  cloudyNightOutline,
  happy,
  happyOutline,
  heartOutline,
  moonOutline,
  pulseOutline,
  removeOutline,
  restaurant,
  restaurantOutline,
  sad,
  sadOutline,
  syncCircle,
  syncCircleOutline,
} from "ionicons/icons";
import type { CSSProperties, ReactNode } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import { SYMPTOMS } from "./close-day";
import { closeDayHaptics } from "./close-day-haptics";
import {
  PAIN_RANGE,
  SLEEP_RANGE,
  SYMPTOM_IDS,
  sleepParts,
} from "./close-day-form";
import type {
  CloseDayField,
  SymptomId,
  SymptomSelection,
} from "./close-day-form";

/**
 * AWA-199: controles visuales del cierre diario. Cada control es un campo
 * enfocable (`data-field`) para que la validación lo desplace a vista, anuncia
 * su error con `aria-describedby` y respeta targets de 44 px.
 */

interface FieldProps {
  field: CloseDayField;
  label: string;
  icon?: string;
  error?: string;
  /** Texto visible del valor actual, junto a la etiqueta. */
  value?: ReactNode;
  /** AWA-238: la respuesta llegó llena y sigue sin tocar; explica de dónde sale. */
  prefill?: string;
  className?: string;
  children: ReactNode;
}

function errorId(field: CloseDayField) {
  return `wc-${field}-error`;
}

function prefillId(field: CloseDayField) {
  return `wc-${field}-prefill`;
}

/** Contenedor común: `fieldset` + `legend` dan el nombre del grupo al lector. */
export function CloseDayField({
  field,
  label,
  icon,
  error,
  value,
  prefill,
  className,
  children,
}: FieldProps) {
  const { t } = useI18n();
  const labelId = `wc-${field}-label`;
  return (
    <fieldset
      className={`wc-field${className ? ` ${className}` : ""}`}
      data-field={field}
      data-invalid={error ? "true" : undefined}
      data-prefilled={prefill ? "true" : undefined}
      tabIndex={-1}
      aria-describedby={error ? errorId(field) : undefined}
    >
      <legend id={labelId} className="wc-sr">{label}</legend>
      <div className="wc-field-head" aria-hidden="true">
        {icon && <IonIcon icon={icon} aria-hidden="true" />}
        <span className="wc-field-label">{label}</span>
        {value !== undefined && <span className="wc-field-value">{value}</span>}
        {prefill && <span className="wc-prefill-badge">{t("Precargado")}</span>}
      </div>
      {prefill && (
        <p id={prefillId(field)} className="wc-prefill-note">
          {prefill}
        </p>
      )}
      {children}
      {error && (
        <p id={errorId(field)} className="wc-field-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function useSleepText() {
  const { t } = useI18n();
  return (hours: number) => {
    const { hours: h, minutes } = sleepParts(hours);
    return {
      visual: minutes
        ? t("{hours} h {minutes} min", { hours: String(h), minutes: String(minutes) })
        : t("{hours} h", { hours: String(h) }),
      spoken: minutes
        ? t("{hours} horas {minutes} minutos", { hours: String(h), minutes: String(minutes) })
        : t("{hours} horas", { hours: String(h) }),
    };
  };
}

/** Posición visual inicial del control mientras el sueño sigue sin registrar. */
const SLEEP_RESTING = 7.5;

/**
 * Sueño con `input type="range"` nativo: `IonRange` no expone `aria-valuetext`
 * (solo el número), y el lector debe anunciar "7 horas 15 minutos". Hasta que
 * el paciente toca el control el valor queda pendiente y no se envía.
 */
export function SleepControl({
  value,
  onChange,
  error,
}: {
  value?: number;
  onChange: (hours: number) => void;
  error?: string;
}) {
  const { t } = useI18n();
  const format = useSleepText();
  const shown = value ?? SLEEP_RESTING;
  const text = value === undefined ? null : format(value);
  const fill =
    ((shown - SLEEP_RANGE.min) / (SLEEP_RANGE.max - SLEEP_RANGE.min)) * 100;
  const commit = (raw: string) => {
    const next = Number(raw);
    if (!Number.isFinite(next)) return;
    if (next !== value) closeDayHaptics.selection();
    onChange(next);
  };
  return (
    <CloseDayField
      field="sleepHours"
      label={t("Sueño")}
      icon={moonOutline}
      error={error}
      className="wc-sleep"
      value={text?.visual ?? t("Sin registrar")}
    >
      <input
        id="wc-sleep"
        className="wc-range"
        type="range"
        min={SLEEP_RANGE.min}
        max={SLEEP_RANGE.max}
        step={SLEEP_RANGE.step}
        value={shown}
        data-pending={value === undefined ? "true" : undefined}
        style={{ "--wc-fill": `${fill}%` } as CSSProperties}
        aria-labelledby="wc-sleepHours-label"
        aria-valuetext={text?.spoken ?? t("Sin registrar")}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? errorId("sleepHours") : undefined}
        onChange={(event) => commit(event.currentTarget.value)}
        onPointerUp={(event) => {
          if (value === undefined) commit(event.currentTarget.value);
        }}
        onKeyUp={(event) => {
          if (value === undefined && event.key === "Enter")
            commit(event.currentTarget.value);
        }}
      />
      <span className="wc-range-ends" aria-hidden="true">
        <span>{format(SLEEP_RANGE.min).visual}</span>
        <span>{format(SLEEP_RANGE.max).visual}</span>
      </span>
    </CloseDayField>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  content?: ReactNode;
  icon?: string;
  hint?: string;
}

/**
 * Elección única con `IonRadioGroup` (rol radiogroup nativo de Ionic).
 * `IonSegment` se descarta: sus botones exponen `role="tab"`, no de formulario.
 */
export function ChoiceGroup<T extends string>({
  field,
  label,
  icon,
  options,
  value,
  onChange,
  error,
  display,
  prefill,
  className,
}: {
  field: CloseDayField;
  label: string;
  icon?: string;
  options: readonly ChoiceOption<T>[];
  value?: T;
  onChange: (value: T) => void;
  error?: string;
  display?: ReactNode;
  prefill?: string;
  className?: string;
}) {
  return (
    <CloseDayField
      field={field}
      label={label}
      icon={icon}
      error={error}
      value={display}
      prefill={prefill}
      className={className}
    >
      <IonRadioGroup
        className={`wc-choices${error ? " ion-invalid ion-touched" : ""}`}
        style={{ "--wc-choices": options.length } as CSSProperties}
        value={value}
        data-value={value}
        aria-label={label}
        aria-describedby={prefill ? prefillId(field) : undefined}
        onIonChange={(event) => {
          closeDayHaptics.selection();
          onChange(event.detail.value as T);
        }}
      >
        {options.map((option) => (
          <IonRadio
            key={option.value}
            value={option.value}
            className="wc-choice"
            aria-label={option.label}
            aria-describedby={option.hint ? `wc-${field}-${option.value}-hint` : undefined}
            labelPlacement="end"
            justify="start"
          >
            {option.hint ? (
              <span className="wc-tile">
                <span className="wc-tile-icons" aria-hidden="true">
                  <IonIcon icon={option.icon} />
                  <IonIcon icon={checkmark} className="wc-tile-check" />
                </span>
                <span className="wc-tile-label">{option.label}</span>
                <small
                  aria-hidden="true"
                  id={`wc-${field}-${option.value}-hint`}
                  className="wc-tile-hint"
                >
                  {option.hint}
                </small>
              </span>
            ) : option.content ?? option.label}
          </IonRadio>
        ))}
      </IonRadioGroup>
    </CloseDayField>
  );
}

/** Dolor 0–10 con stepper; sin valor hasta el primer toque ("−" registra 0). */
export function PainStepper({
  value,
  onChange,
  error,
}: {
  value?: number;
  onChange: (pain: number) => void;
  error?: string;
}) {
  const { t } = useI18n();
  const step = (delta: number) => {
    const next =
      value === undefined
        ? delta < 0
          ? PAIN_RANGE.min
          : PAIN_RANGE.min + 1
        : Math.min(PAIN_RANGE.max, Math.max(PAIN_RANGE.min, value + delta));
    closeDayHaptics.selection();
    onChange(next);
  };
  return (
    <CloseDayField
      field="pain"
      label={t("Dolor")}
      icon={pulseOutline}
      error={error}
      className="wc-pain"
    >
      <div className="wc-stepper">
        <IonButton
          fill="clear"
          className="wc-step"
          aria-label={t("Bajar dolor")}
          disabled={value === PAIN_RANGE.min}
          onClick={() => step(-1)}
        >
          <IonIcon icon={removeOutline} aria-hidden="true" />
        </IonButton>
        <output className="wc-step-value" aria-live="polite" aria-atomic="true">
          <span aria-hidden="true">
            {value ?? "–"}
            <small>/{PAIN_RANGE.max}</small>
          </span>
          <span className="wc-sr">
            {value === undefined
              ? t("Dolor sin registrar")
              : t("Dolor {value} de 10", { value: String(value) })}
          </span>
        </output>
        <IonButton
          fill="clear"
          className="wc-step"
          aria-label={t("Subir dolor")}
          disabled={value === PAIN_RANGE.max}
          onClick={() => step(1)}
        >
          <IonIcon icon={addOutline} aria-hidden="true" />
        </IonButton>
      </div>
      <p className="wc-pain-hint">{t("0 es sin dolor.")}</p>
    </CloseDayField>
  );
}

/**
 * AWA-238: un ícono por opción, de la familia de la app (ionicons). Al elegirla
 * pasa de contorno a relleno (la batería no tiene relleno propio: ahí cambian
 * fondo, borde y peso del chip, como en las demás).
 */
const SYMPTOM_ICONS: Record<SymptomId | "none", { off: string; on: string }> = {
  none: { off: happyOutline, on: happy },
  mareo: { off: syncCircleOutline, on: syncCircle },
  fatiga: { off: batteryDeadOutline, on: batteryDead },
  hambre: { off: restaurantOutline, on: restaurant },
  insomnio: { off: cloudyNightOutline, on: cloudyNight },
  nauseas: { off: sadOutline, on: sad },
};

/** Síntomas soportados por el contrato + "Ninguno" excluyente. Opcional. */
export function SymptomChips({
  headingRef,
  selection,
  onToggle,
}: {
  headingRef?: React.Ref<HTMLHeadingElement>;
  selection: SymptomSelection;
  onToggle: (choice: SymptomId | "none") => void;
}) {
  const { t } = useI18n();
  const choices: { id: SymptomId | "none"; label: string; checked: boolean }[] =
    [
      { id: "none", label: t("Ninguno"), checked: selection.none },
      ...SYMPTOM_IDS.map((id) => ({
        id,
        label: t(SYMPTOMS[id]),
        checked: selection.symptoms.includes(id),
      })),
    ];
  return (
    <section
      className="wc-field wc-symptoms"
      role="group"
      aria-labelledby="wc-symptoms-title"
      aria-describedby="wc-symptoms-optional"
    >
      <div className="wc-field-head">
        <IonIcon icon={heartOutline} aria-hidden="true" />
        <h2 className="wc-field-label" id="wc-symptoms-title" ref={headingRef} tabIndex={-1}>
          {t("¿Algo más hoy?")}
        </h2>
        <span className="wc-optional" id="wc-symptoms-optional">{t("Opcional")}</span>
      </div>
      <div className="wc-chips">
        {choices.map(({ id, label, checked }) => (
          <IonCheckbox
            key={id}
            className="wc-chip"
            checked={checked}
            labelPlacement="end"
            justify="start"
            onIonChange={() => {
              closeDayHaptics.selection();
              onToggle(id);
            }}
          >
            <span className="wc-chip-content">
              <IonIcon
                icon={checked ? SYMPTOM_ICONS[id].on : SYMPTOM_ICONS[id].off}
                className="wc-chip-icon"
                aria-hidden="true"
              />
              {label}
            </span>
          </IonCheckbox>
        ))}
      </div>
    </section>
  );
}
