import { useRef, useState } from "react";
import { IonButton, IonInput, IonNote } from "@ionic/react";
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
import "./supplements.css";

type Unit = "g" | "mg" | "cápsula";

const UNIT_OPTIONS: readonly { value: Unit; label: string }[] = [
  { value: "g", label: "g" },
  { value: "mg", label: "mg" },
  { value: "cápsula", label: "cáps." },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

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
 * Registrar suplemento (P2 · 14, AWA-209): nombre, dosis con stepper y
 * unidad, hora diaria de la toma y nota de seguridad. Guarda un tratamiento
 * `supplement` con la API existente de medicamentos (toma diaria: el contrato
 * no admite días alternos ni objetivo relacionado).
 */
export function SupplementRegisterSheet({
  isOpen,
  owner,
  onDismiss,
  onSaved,
}: SupplementRegisterSheetProps) {
  const { t } = useI18n();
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

  return (
    <BottomSheet
      isOpen={isOpen}
      onDismiss={() => {
        reset();
        onDismiss();
      }}
      title={t("Registrar suplemento")}
      className="sp-register"
      footer={
        <IonButton
          expand="block"
          className="sp-save"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? t("Guardando…") : t("Guardar suplemento")}
        </IonButton>
      }
    >
      <div className="sp-form">
        <IonInput
          className="sp-field"
          label={t("Suplemento")}
          labelPlacement="stacked"
          placeholder={t("Ej.: creatina, omega 3")}
          value={name}
          maxlength={120}
          disabled={saving}
          onIonInput={(event) => setName(event.detail.value ?? "")}
        />

        <div className="sp-dose-row">
          <Stepper
            label={t("Dosis")}
            value={dosage}
            onChange={setDosage}
            min={0.5}
            max={1000}
            step={dosage < 5 ? 0.5 : 1}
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

        <label className="sp-time">
          <span>{t("Hora de la toma · todos los días")}</span>
          <input
            type="time"
            value={time}
            required
            disabled={saving}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
        <p className="sp-hint">
          {t("Vita te avisa a esa hora si tienes los recordatorios activos.")}
        </p>

        {error && (
          <IonNote role="alert" color="danger" className="sp-error">
            {error}
          </IonNote>
        )}

        <p className="sp-safety-inline">
          {t(
            "Consulta a tu profesional antes de combinar suplementos o péptidos.",
          )}
        </p>
      </div>
    </BottomSheet>
  );
}
