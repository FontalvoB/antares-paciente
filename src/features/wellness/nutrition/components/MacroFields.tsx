import { useState } from "react";
import { IonInput } from "@ionic/react";
import { useI18n } from "../../../../i18n/I18nContext";
import type { PhotoDraft } from "../diet-store";
import { PHOTO_FIELDS, PHOTO_KEYS } from "../photo-draft";
import { FIELD_ERROR_COPY, fieldError, OPTIONAL_FIELDS } from "../manual-entry";

interface MacroFieldsProps {
  draft: PhotoDraft;
  onChange: (draft: PhotoDraft) => void;
  /** Muestra todos los errores (p. ej. tras intentar confirmar). */
  showAllErrors?: boolean;
  requireGrams?: boolean;
}

/** Seis campos editables con validación inline; porción y fibra son opcionales. */
export function MacroFields({
  draft,
  onChange,
  showAllErrors = false,
  requireGrams = false,
}: MacroFieldsProps) {
  const { t } = useI18n();
  const [touched, setTouched] = useState<
    Partial<Record<keyof PhotoDraft, boolean>>
  >({});
  return (
    <div className="wl-diet-fields">
      {PHOTO_KEYS.map((key) => {
        const portion = key === "grams" && requireGrams;
        const error =
          fieldError(key, draft[key]) ??
          (portion && !Number(draft[key].replace(",", "."))
            ? "required"
            : null);
        const visible = Boolean(error && (touched[key] || showAllErrors));
        const optional =
          !portion && (OPTIONAL_FIELDS as readonly string[]).includes(key);
        return (
          <IonInput
            key={key}
            className={`${visible ? "ion-invalid ion-touched" : "ion-valid"}`}
            label={t(PHOTO_FIELDS[key])}
            labelPlacement="stacked"
            fill="outline"
            inputmode="decimal"
            required={!optional}
            helperText={optional ? t("Opcional") : undefined}
            errorText={error ? t(FIELD_ERROR_COPY[error]) : undefined}
            value={draft[key]}
            onIonBlur={() =>
              setTouched((current) => ({ ...current, [key]: true }))
            }
            onIonInput={(event) =>
              onChange({ ...draft, [key]: event.detail.value ?? "" })
            }
          />
        );
      })}
    </div>
  );
}
