import { supplementStep } from "./supplement-step";
import {
  COPY,
  DOSE_RANGE,
  PRODUCT_TYPES,
  SUPPLEMENT_PRESETS,
  type Unit,
} from "./supplement-form";
import { useRef, useState, type ReactNode } from "react";
import { IonButton, IonIcon, IonInput, IonNote } from "@ionic/react";
import { shieldCheckmarkOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { BottomSheet } from "../../../components/ia/BottomSheet";
import { Stepper } from "../../../components/ia/Stepper";
import { ChipGroup } from "../../../components/ia/ChipGroup";
import { ApiError } from "../../../utils/apiClient";
import { toLocalISODate } from "../../../utils/dates";
import {
  createMedicationRequestId,
  createMyMedication,
  type CreateMedicationRequest,
  type MedicationProductType,
} from "../../../utils/medicationsApi";
import { success } from "../../../services/haptics";
import pearlSrc from "../../../assets/vita/vita-insight-pearl@3x.png";
import "./supplements.css";

/**
 * Unidades. g, mg y cáps. no se traducen: Vita (visible.ts) las elige por ese
 * texto exacto. Las nuevas (AWA-245) pasan por t() al mostrarse.
 */
const UNIT_OPTIONS: readonly { value: Unit; label: string }[] = [
  { value: "g", label: "g" },
  { value: "mg", label: "mg" },
  { value: "mcg", label: "mcg" },
  { value: "UI", label: "UI" },
  { value: "cápsula", label: "cáps." },
  { value: "tableta", label: "tab." },
  { value: "ml", label: "ml" },
];

/** Atajos de hora: el campo de hora sigue aceptando cualquier otra. */
const TIME_PRESETS: readonly { value: string; label: string }[] = [
  { value: "08:00", label: "Mañana" },
  { value: "13:00", label: "Mediodía" },
  { value: "21:00", label: "Noche" },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

interface SupplementRegisterFormProps {
  owner: string;
  onSaved: (productType: MedicationProductType) => void | Promise<void>;
  /** Contenedor del formulario (hoja o vista) con el botón de guardar al pie. */
  frame: (parts: {
    body: ReactNode;
    footer: ReactNode;
    reset: () => void;
    /** Título según el tipo elegido (clave i18n ya traducida). */
    title: string;
  }) => ReactNode;
}

interface SupplementRegisterSheetProps {
  isOpen: boolean;
  owner: string;
  onDismiss: () => void;
  onSaved: (productType: MedicationProductType) => void | Promise<void>;
}

/** Validación del formulario: devuelve la clave i18n del error o `null`. */
export function validateSupplement(
  name: string,
  dosage: number,
  time: string,
  productType: MedicationProductType = "supplement",
): string | null {
  if (!name.trim()) return COPY[productType].missing;
  if (!Number.isFinite(dosage) || dosage <= 0)
    return "La dosis debe ser mayor que 0.";
  // El servidor guarda hasta 4 decimales.
  if (Math.round(dosage * 10_000) / 10_000 !== dosage)
    return "Usa como máximo 4 decimales en la dosis.";
  if (!TIME_PATTERN.test(time)) return "Elige la hora de la toma.";
  return null;
}

/**
 * Registrar suplemento (P2 · 14, AWA-209) como hoja, para Nutrición. Inicio
 * usa el mismo formulario en la vista `SupplementRegisterPage`.
 */
export function SupplementRegisterSheet({
  isOpen,
  owner,
  onDismiss,
  onSaved,
}: SupplementRegisterSheetProps) {
  return (
    <SupplementRegisterForm
      owner={owner}
      onSaved={onSaved}
      frame={({ body, footer, reset, title }) => (
        <BottomSheet
          isOpen={isOpen}
          onDismiss={() => {
            reset();
            onDismiss();
          }}
          title={title}
          className="sp-register"
          footer={footer}
        >
          {body}
        </BottomSheet>
      )}
    />
  );
}

/**
 * Formulario: tipo (suplemento, vitamina o medicamento), atajos frecuentes,
 * nombre, dosis (selector o escrita) y unidad, hora diaria de la toma y nota de
 * seguridad. Guarda un tratamiento con la API existente de medicamentos (toma
 * diaria: el contrato no admite días alternos ni objetivo relacionado).
 *
 * Vita (visible.ts) solo opera el nombre, la dosis y la unidad de un
 * suplemento: el tipo y los atajos llevan `data-vita-block`, y en modo
 * medicamento también la fila de dosis.
 */
export function SupplementRegisterForm({
  owner,
  onSaved,
  frame,
}: SupplementRegisterFormProps) {
  const { t, lang } = useI18n();
  const [productType, setProductType] =
    useState<MedicationProductType>("supplement");
  const [name, setName] = useState("");
  const [dosage, setDosage] = useState(1);
  const [doseValid, setDoseValid] = useState(true);
  // Reinicia el texto escrito en el selector al limpiar el formulario.
  const [doseKey, setDoseKey] = useState(0);
  const [unit, setUnit] = useState<Unit>("g");
  const [time, setTime] = useState("08:00");
  const nameInput = useRef<HTMLIonInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Un reintento con los mismos datos reutiliza el id: el backend no duplica.
  const operation = useRef<{
    signature: string;
    body: CreateMedicationRequest;
  } | null>(null);

  const reset = () => {
    setProductType("supplement");
    setName("");
    setDosage(1);
    setDoseValid(true);
    setDoseKey((key) => key + 1);
    setUnit("g");
    setTime("08:00");
    setError(null);
    operation.current = null;
  };

  const save = async () => {
    if (saving) return;
    if (!doseValid) {
      setError(
        t("Escribe una dosis mayor que 0 y de hasta {max}.", {
          max: number(DOSE_RANGE.max),
        }),
      );
      return;
    }
    const invalid = validateSupplement(name, dosage, time, productType);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const body = {
      medicationId: null,
      name: name.trim(),
      productType,
      dosage,
      unit,
      route: "oral",
      instructions: "",
      times: [time],
      timeZone: zone,
      startDate: toLocalISODate(),
      endDate: null,
    };
    const signature = JSON.stringify(body);
    if (operation.current?.signature !== signature) {
      operation.current = {
        signature,
        body: { ...body, clientRequestId: createMedicationRequestId() },
      };
    }
    setSaving(true);
    setError(null);
    try {
      await createMyMedication(owner, operation.current.body);
      success();
      const savedType = productType;
      reset();
      await onSaved(savedType);
    } catch (failure) {
      setError(
        t(
          failure instanceof ApiError && failure.status === 400
            ? "Revisa la dosis, los horarios y las fechas."
            : failure instanceof ApiError &&
                [401, 403, 404].includes(failure.status)
              ? "No tienes acceso a este módulo."
              : "No pudimos guardar. Reintenta cuando tengas conexión.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  // Sin separador de miles: el valor se puede volver a escribir tal cual.
  const number = (value: number) =>
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 4,
      useGrouping: false,
    }).format(value);

  const preset = TIME_PRESETS.find((item) => item.value === time)?.value;
  // Misma forma que las tomas de la lista («08:00 p. m.»), sin partirse.
  const clock = (value: string) => {
    if (!TIME_PATTERN.test(value)) return value;
    const [hours, minutes] = value.split(":").map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date
      .toLocaleTimeString(lang === "en" ? "en-US" : "es-CO", {
        hour: "2-digit",
        minute: "2-digit",
      })
      .replace(/\s/g, "\u00a0");
  };
  const cleanName = name.trim();
  const copy = COPY[productType];
  const medication = productType === "medication";
  // Los atajos se ven mientras no hay nombre; al elegir o escribir uno se apartan.
  const showPresets = !medication && !cleanName;

  const choosePreset = (preset: (typeof SUPPLEMENT_PRESETS)[number]) => {
    if (saving) return;
    setName(t(preset.label));
    setUnit(preset.unit);
    setProductType(preset.productType);
    setError(null);
  };

  const footer = (
    <IonButton
      expand="block"
      className="sp-save"
      // Cadena: el envoltorio de Ionic pasa un booleano como propiedad, no como atributo.
      data-vita-block={medication ? "" : undefined}
      disabled={saving}
      onClick={() => void save()}
    >
      {saving ? t("Guardando…") : t(copy.save)}
    </IonButton>
  );

  const body = (
    // Registrar un medicamento queda fuera del alcance de Vita (visible.ts).
    <div className="sp-form" data-vita-block={medication || undefined}>
      <div data-vita-block>
        <ChipGroup
          label={t("Tipo")}
          hideLabel
          options={PRODUCT_TYPES.map((item) => ({
            value: item.value,
            label: t(item.label),
          }))}
          value={productType}
          onChange={(value) => {
            setProductType(value);
            setError(null);
          }}
          disabled={saving}
          className="sp-types"
        />
      </div>

      {showPresets && (
        <fieldset className="sp-block sp-presets" data-vita-block>
          <legend className="sp-block-label">{t("Frecuentes")}</legend>
          <div className="ia-chips-list">
            {SUPPLEMENT_PRESETS.map((preset) => (
              <IonButton
                key={preset.label}
                size="small"
                fill="outline"
                className="sp-preset"
                disabled={saving}
                onClick={() => choosePreset(preset)}
              >
                {t(preset.label)}
              </IonButton>
            ))}
            <IonButton
              size="small"
              fill="clear"
              className="sp-preset sp-preset-other"
              disabled={saving}
              onClick={() => void nameInput.current?.setFocus()}
            >
              {t("Otro")}
            </IonButton>
          </div>
        </fieldset>
      )}

      <IonInput
        ref={nameInput}
        className="sp-field"
        label={t(copy.field)}
        labelPlacement="stacked"
        placeholder={t(copy.placeholder)}
        value={name}
        maxlength={120}
        autocapitalize="sentences"
        autocomplete="off"
        enterkeyhint="done"
        clearInput
        disabled={saving}
        onIonInput={(event) => setName(event.detail.value ?? "")}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLElement).blur();
        }}
      />

      <fieldset className="sp-block">
        <legend className="sp-block-label">{t("Dosis")}</legend>
        <div
          className="sp-dose-row"
          data-vita-draft="supplement-dose"
          data-vita-block={medication || undefined}
        >
          <Stepper
            key={doseKey}
            label={t("Dosis")}
            value={dosage}
            onChange={(value) => {
              setDosage(value);
              if (error) setError(null);
            }}
            min={DOSE_RANGE.min}
            max={DOSE_RANGE.max}
            step={supplementStep(dosage)}
            size="md"
            format={number}
            disabled={saving}
            editable
            strictStepDown
            onValidityChange={setDoseValid}
          />
          <ChipGroup
            label={t("Unidad")}
            hideLabel
            options={UNIT_OPTIONS.map((item) =>
              ["g", "mg", "cápsula"].includes(item.value)
                ? item
                : { ...item, label: t(item.label) },
            )}
            value={unit}
            onChange={setUnit}
            disabled={saving}
            className="sp-units"
          />
        </div>
      </fieldset>

      <fieldset className="sp-block">
        <legend className="sp-block-label">{t("Hora de la toma")}</legend>
        <ChipGroup
          label={t("Momento del día")}
          hideLabel
          options={TIME_PRESETS.map((item) => ({
            value: item.value,
            label: `${t(item.label)}\n${clock(item.value)}`,
          }))}
          value={preset}
          onChange={setTime}
          disabled={saving}
          className="sp-times"
        />
        <label className="sp-time">
          <span>{t("Otra hora")}</span>
          <input
            type="time"
            value={time}
            required
            disabled={saving}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
      </fieldset>

      <p className="sp-summary" aria-live="polite">
        <img src={pearlSrc} alt="" aria-hidden="true" />
        <span className="sp-summary-copy">
          <strong>
            {cleanName
              ? t("{name}, todos los días a las {time}", {
                  name: cleanName,
                  time: clock(time),
                })
              : t("Todos los días a las {time}", { time: clock(time) })}
          </strong>
          <span className="sp-summary-hint">
            {t("Vita te avisa a esa hora si tienes los recordatorios activos.")}
          </span>
        </span>
      </p>

      {error && (
        <IonNote role="alert" color="danger" className="sp-error">
          {error}
        </IonNote>
      )}

      <p className="sp-safety-inline">
        <IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />
        <span>
          {t(
            medication
              ? "Registra la dosis que te indicó tu profesional de salud."
              : "Consulta a tu profesional antes de combinar suplementos o péptidos.",
          )}
        </span>
      </p>
    </div>
  );

  return frame({ body, footer, reset, title: t(copy.title) });
}
