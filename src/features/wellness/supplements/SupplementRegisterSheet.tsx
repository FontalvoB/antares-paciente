import { supplementStep } from "./supplement-step";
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
} from "../../../utils/medicationsApi";
import { success } from "../../../services/haptics";
import pearlSrc from "../../../assets/vita/vita-insight-pearl@3x.png";
import "./supplements.css";

type Unit = "g" | "mg" | "cápsula";

const UNIT_OPTIONS: readonly { value: Unit; label: string }[] = [
  { value: "g", label: "g" },
  { value: "mg", label: "mg" },
  { value: "cápsula", label: "cáps." },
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
  onSaved: () => void | Promise<void>;
  /** Contenedor del formulario (hoja o vista) con el botón de guardar al pie. */
  frame: (parts: {
    body: ReactNode;
    footer: ReactNode;
    reset: () => void;
  }) => ReactNode;
}

interface SupplementRegisterSheetProps {
  isOpen: boolean;
  owner: string;
  onDismiss: () => void;
  onSaved: () => void | Promise<void>;
}

/** Validación del formulario: devuelve la clave i18n del error o `null`. */
export function validateSupplement(
  name: string,
  dosage: number,
  time: string,
): string | null {
  if (!name.trim()) return "Escribe el nombre del suplemento.";
  if (!Number.isFinite(dosage) || dosage <= 0)
    return "La dosis debe ser mayor que 0.";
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
  const { t } = useI18n();
  return (
    <SupplementRegisterForm
      owner={owner}
      onSaved={onSaved}
      frame={({ body, footer, reset }) => (
        <BottomSheet
          isOpen={isOpen}
          onDismiss={() => {
            reset();
            onDismiss();
          }}
          title={t("Registrar suplemento")}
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
 * Formulario: nombre, dosis con stepper y unidad, hora diaria de la toma y
 * nota de seguridad. Guarda un tratamiento `supplement` con la API existente
 * de medicamentos (toma diaria: el contrato no admite días alternos ni
 * objetivo relacionado).
 */
export function SupplementRegisterForm({
  owner,
  onSaved,
  frame,
}: SupplementRegisterFormProps) {
  const { t, lang } = useI18n();
  const [name, setName] = useState("");
  const [dosage, setDosage] = useState(1);
  const [unit, setUnit] = useState<Unit>("g");
  const [time, setTime] = useState("08:00");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Un reintento con los mismos datos reutiliza el id: el backend no duplica.
  const operation = useRef<{
    signature: string;
    body: CreateMedicationRequest;
  } | null>(null);

  const reset = () => {
    setName("");
    setDosage(1);
    setUnit("g");
    setTime("08:00");
    setError(null);
    operation.current = null;
  };

  const save = async () => {
    if (saving) return;
    const invalid = validateSupplement(name, dosage, time);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const body = {
      medicationId: null,
      name: name.trim(),
      productType: "supplement" as const,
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
      reset();
      await onSaved();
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

  const number = (value: number) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(
      value,
    );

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

  const footer = (
    <IonButton
      expand="block"
      className="sp-save"
      disabled={saving}
      onClick={() => void save()}
    >
      {saving ? t("Guardando…") : t("Guardar suplemento")}
    </IonButton>
  );

  const body = (
    <div className="sp-form">
      <IonInput
        className="sp-field"
        label={t("Suplemento")}
        labelPlacement="stacked"
        placeholder={t("Ej.: creatina, omega 3")}
        value={name}
        maxlength={120}
        autocapitalize="sentences"
        autocomplete="off"
        enterkeyhint="done"
        disabled={saving}
        onIonInput={(event) => setName(event.detail.value ?? "")}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLElement).blur();
        }}
      />

      <fieldset className="sp-block">
        <legend className="sp-block-label">{t("Dosis")}</legend>
        <div className="sp-dose-row" data-vita-draft="supplement-dose">
          <Stepper
            label={t("Dosis")}
            value={dosage}
            onChange={setDosage}
            min={0.5}
            max={1000}
            step={supplementStep(dosage)}
            size="md"
            format={number}
            disabled={saving}
          />
          <ChipGroup
            label={t("Unidad")}
            hideLabel
            options={UNIT_OPTIONS}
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
            "Consulta a tu profesional antes de combinar suplementos o péptidos.",
          )}
        </span>
      </p>
    </div>
  );

  return frame({ body, footer, reset });
}
