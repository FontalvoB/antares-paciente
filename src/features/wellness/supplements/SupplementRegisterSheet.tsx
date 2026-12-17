import {
  COPY,
  DOSE_RANGE,
  PRESETS_PREVIEW,
  PRODUCT_TYPES,
  fold,
  matchPresets,
  type SupplementPreset,
  type Unit,
} from "./supplement-form";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IonButton,
  IonIcon,
  IonInput,
  IonItem,
  IonList,
  IonNote,
  IonSkeletonText,
} from "@ionic/react";
import { addOutline, shieldCheckmarkOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { BottomSheet } from "../../../components/ia/BottomSheet";
import { ChipGroup } from "../../../components/ia/ChipGroup";
import { DoseInput } from "./DoseInput";
import { ApiError } from "../../../utils/apiClient";
import { toLocalISODate } from "../../../utils/dates";
import {
  createMedicationRequestId,
  createMyMedication,
  searchMedicationCatalog,
  type CreateMedicationRequest,
  type MedicationCatalogItem,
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

/** Concentración y presentación del catálogo que no repite el nombre. */
function catalogDetails(item: MedicationCatalogItem) {
  const name = item.name.toLowerCase();
  return [item.strength, item.doseForm]
    .filter((detail) => detail && !name.includes(detail.toLowerCase()))
    .join(" · ");
}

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
 * Formulario: tipo (suplemento, vitamina o medicamento), nombre con lista
 * para elegir (AWA-236: frecuentes locales o, con «Medicamento», el catálogo
 * existente) y nombre libre si no está, dosis escrita con teclado numérico y
 * unidad, hora diaria de la toma y nota de seguridad. Guarda un tratamiento con la API existente de medicamentos (toma
 * diaria: el contrato no admite días alternos ni objetivo relacionado).
 *
 * Vita (visible.ts) solo opera el nombre, la dosis y la unidad de un
 * suplemento: el tipo y la lista llevan `data-vita-block`, y en modo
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
  // Elegido de la lista o confirmado como nombre libre: la lista se aparta.
  const [picked, setPicked] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // Producto del catálogo elegido (solo medicamento); escribir otro nombre lo suelta.
  const [catalogItem, setCatalogItem] = useState<MedicationCatalogItem | null>(
    null,
  );
  const [dosage, setDosage] = useState(1);
  const [doseValid, setDoseValid] = useState(true);
  // Reinicia el texto escrito en la dosis al limpiar el formulario.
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
    setPicked(false);
    setShowAll(false);
    setCatalogItem(null);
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
    const fromCatalog = productType === "medication" ? catalogItem : null;
    const body = {
      medicationId: fromCatalog && !fromCatalog.rxCui ? fromCatalog.id : null,
      ...(fromCatalog?.rxCui && { rxCui: fromCatalog.rxCui }),
      name: name.trim(),
      productType,
      dosage,
      unit,
      route: fromCatalog?.route?.trim() || "oral",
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

  // Medicamento: el catálogo existente desde 2 letras, con una pausa al escribir.
  const [searchTerm, setSearchTerm] = useState("");
  const querying = medication && !picked && cleanName.length >= 2;
  useEffect(() => {
    if (!querying) return;
    const timer = window.setTimeout(() => setSearchTerm(cleanName), 275);
    return () => window.clearTimeout(timer);
  }, [cleanName, querying]);
  const catalog = useQuery({
    queryKey: ["medications", "catalog", owner, lang, searchTerm],
    queryFn: ({ signal }) => searchMedicationCatalog(owner, searchTerm, signal),
    enabled: querying && searchTerm === cleanName,
    retry: false,
    gcTime: 0,
  });
  const catalogItems = querying && searchTerm === cleanName ? catalog.data ?? [] : [];
  const searching =
    querying && (searchTerm !== cleanName || catalog.isFetching);
  const catalogFailed = querying && !searching && catalog.isError;

  const matches = medication
    ? []
    : matchPresets(cleanName, productType, (preset) => t(preset.label));
  const visiblePresets =
    cleanName || showAll ? matches : matches.slice(0, PRESETS_PREVIEW);
  // Pocos resultados a la vista: «Usar «X»» queda siempre a mano.
  const visibleCatalog = showAll
    ? catalogItems
    : catalogItems.slice(0, PRESETS_PREVIEW);
  // «Usar «X»» salvo que lo escrito ya sea exactamente una opción de la lista.
  const exact =
    matches.some((preset) => fold(t(preset.label)) === fold(cleanName)) ||
    catalogItems.some((item) => fold(item.name) === fold(cleanName));
  const showList = !picked;

  const pick = (nextName: string) => {
    setName(nextName);
    setPicked(true);
    setError(null);
  };
  const choosePreset = (preset: SupplementPreset) => {
    if (saving) return;
    pick(t(preset.label));
    setUnit(preset.unit);
    setProductType(preset.productType);
  };
  const chooseCatalog = (item: MedicationCatalogItem) => {
    if (saving) return;
    pick(item.name);
    setCatalogItem(item);
    // «MG» o «mg»: la unidad del catálogo se usa si es una de las nuestras.
    const suggested = UNIT_OPTIONS.find(
      (option) => fold(option.value) === fold(item.doseUnit ?? ""),
    );
    if (suggested) setUnit(suggested.value);
  };
  const keepTyped = () => {
    if (saving || !cleanName) return;
    pick(cleanName);
    setCatalogItem(null);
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

      <div className="sp-name">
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
          onIonInput={(event) => {
            setName(event.detail.value ?? "");
            setPicked(false);
            setShowAll(false);
            setCatalogItem(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            if (cleanName) setPicked(true);
            (event.target as HTMLElement).blur();
          }}
        />

        {showList && (
          <div className="sp-pick" data-vita-block>
            {(visiblePresets.length > 0 || catalogItems.length > 0) && (
              <IonList
                inset={false}
                lines="full"
                className="sp-options"
                aria-label={t(
                  medication ? "Resultados del catálogo" : "Lista de frecuentes",
                )}
              >
                {visiblePresets.map((preset) => (
                  <IonItem
                    key={preset.label}
                    button
                    detail={false}
                    disabled={saving}
                    className="sp-option"
                    onClick={() => choosePreset(preset)}
                  >
                    <span className="sp-option-name">{t(preset.label)}</span>
                    <IonNote slot="end" className="sp-option-meta">
                      {t(
                        UNIT_OPTIONS.find((item) => item.value === preset.unit)
                          ?.label ?? preset.unit,
                      )}
                    </IonNote>
                  </IonItem>
                ))}
                {visibleCatalog.map((item) => (
                  <IonItem
                    key={item.id}
                    button
                    detail={false}
                    disabled={saving}
                    className="sp-option"
                    onClick={() => chooseCatalog(item)}
                  >
                    <span className="sp-option-name">
                      {item.name}
                      {catalogDetails(item) && (
                        <small className="sp-option-detail">
                          {catalogDetails(item)}
                        </small>
                      )}
                    </span>
                  </IonItem>
                ))}
              </IonList>
            )}

            {searching && (
              <div className="sp-options-loading" role="status">
                <span className="sp-visually-hidden">{t("Buscando…")}</span>
                <IonSkeletonText animated aria-hidden="true" />
                <IonSkeletonText animated aria-hidden="true" />
              </div>
            )}

            <div className="sp-pick-foot" aria-live="polite">
              {medication && cleanName.length < 2 && (
                <p className="sp-pick-hint">
                  {t("Escribe al menos 2 letras para buscar en el catálogo.")}
                </p>
              )}
              {catalogFailed && (
                <p className="sp-pick-hint">
                  {t("No pudimos buscar en el catálogo. Puedes seguir con el nombre escrito.")}{" "}
                  <IonButton
                    fill="clear"
                    size="small"
                    className="sp-pick-retry"
                    onClick={() => void catalog.refetch()}
                  >
                    {t("Reintentar")}
                  </IonButton>
                </p>
              )}
              {cleanName &&
                !searching &&
                !catalogFailed &&
                !exact &&
                visiblePresets.length === 0 &&
                catalogItems.length === 0 &&
                (medication ? cleanName.length >= 2 : true) && (
                  <p className="sp-pick-hint">
                    {t(medication ? "No está en el catálogo." : "No está en la lista.")}
                  </p>
                )}
              {!cleanName && !medication && !showAll && matches.length > PRESETS_PREVIEW && (
                <IonButton
                  fill="clear"
                  size="small"
                  className="sp-pick-more"
                  disabled={saving}
                  onClick={() => setShowAll(true)}
                >
                  {t("Ver los {count} frecuentes", { count: String(matches.length) })}
                </IonButton>
              )}
              {medication && !showAll && catalogItems.length > PRESETS_PREVIEW && (
                <IonButton
                  fill="clear"
                  size="small"
                  className="sp-pick-more"
                  disabled={saving}
                  onClick={() => setShowAll(true)}
                >
                  {t("Ver los {count} resultados", { count: String(catalogItems.length) })}
                </IonButton>
              )}
              {cleanName && !exact && !searching && (
                <IonButton
                  fill="clear"
                  className="sp-pick-free"
                  disabled={saving}
                  onClick={keepTyped}
                >
                  <IonIcon slot="start" icon={addOutline} aria-hidden="true" />
                  {t("Usar «{name}»", { name: cleanName })}
                </IonButton>
              )}
            </div>
          </div>
        )}
      </div>

      <fieldset className="sp-block">
        <legend className="sp-block-label">{t("Dosis")}</legend>
        <div
          className="sp-dose-row"
          data-vita-draft="supplement-dose"
          data-vita-block={medication || undefined}
        >
          <DoseInput
            key={doseKey}
            label={t("Dosis")}
            value={dosage}
            min={DOSE_RANGE.min}
            max={DOSE_RANGE.max}
            unit={t(UNIT_OPTIONS.find((item) => item.value === unit)?.label ?? unit)}
            format={number}
            disabled={saving}
            onChange={(value) => {
              setDosage(value);
              if (error) setError(null);
            }}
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
