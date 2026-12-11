import {
  IonButton,
  IonCheckbox,
  IonIcon,
  IonRadio,
  IonRadioGroup,
} from "@ionic/react";
import { addOutline, moonOutline, pulseOutline, removeOutline } from "ionicons/icons";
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
  className?: string;
  children: ReactNode;
}

function errorId(field: CloseDayField) {
  return `wc-${field}-error`;
}

/** Contenedor común: `fieldset` + `legend` dan el nombre del grupo al lector. */
export function CloseDayField({
  field,
  label,
  icon,
  error,
  value,
  className,
  children,
}: FieldProps) {
  const labelId = `wc-${field}-label`;
  return (
    <fieldset
      className={`wc-field${className ? ` ${className}` : ""}`}
      data-field={field}
      data-invalid={error ? "true" : undefined}
      tabIndex={-1}
      aria-describedby={error ? errorId(field) : undefined}
    >
      <legend id={labelId} className="wc-field-label">
        {icon && <IonIcon icon={icon} aria-hidden="true" />}
        <span>{label}</span>
      </legend>
      {value !== undefined && (
        <span className="wc-field-value" aria-hidden="true">
          {value}
        </span>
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
  /** Nombre accesible y texto visible salvo que `content` lo sustituya. */
  label: string;
  content?: ReactNode;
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
  className?: string;
}) {
  return (
    <CloseDayField
      field={field}
      label={label}
      icon={icon}
      error={error}
      value={display}
      className={className}
    >
      <IonRadioGroup
        className="wc-choices"
        value={value}
        data-value={value}
        aria-labelledby={`wc-${field}-label`}
        aria-invalid={error ? "true" : undefined}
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
            labelPlacement="end"
            justify="start"
          >
            {option.content ?? option.label}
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
    </CloseDayField>
  );
}

/** Síntomas soportados por el contrato + "Ninguno" excluyente. Opcional. */
export function SymptomChips({
  headingRef,
  selection,
  onToggle,
}: {
  headingRef?: React.Ref<HTMLLegendElement>;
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
    <fieldset className="wc-field wc-symptoms">
      <legend className="wc-field-label" ref={headingRef} tabIndex={-1}>
        <span>{t("¿Algo más hoy?")}</span>
      </legend>
      <span className="wc-field-value">{t("Opcional")}</span>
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
            {label}
          </IonCheckbox>
        ))}
      </div>
    </fieldset>
  );
}
