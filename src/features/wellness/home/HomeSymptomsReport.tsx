import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  IonButton,
  IonIcon,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
} from "@ionic/react";
import {
  addCircleOutline,
  alertCircleOutline,
  checkmark,
  checkmarkCircle,
  chevronDownOutline,
  cloudOfflineOutline,
  medkitOutline,
  peopleOutline,
} from "ionicons/icons";
import heartArt from "../../../assets/explore/heart.webp";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { createMedicationRequestId, type MedicationTreatment } from "../../../utils/medicationsApi";
import { reportMyEffect, type EffectRequest } from "../../../utils/medicationMonitoringApi";
import {
  SAVE_FAILURE_COPY,
  SYMPTOM_PRESETS,
  SYMPTOM_SEVERITIES,
  classifySaveFailure,
  severityLabel,
  type SymptomSaveFailure,
  type SymptomSeverity,
} from "./home-symptoms";
import { InsightArt } from "./InsightArt";
import "./home-symptoms-page.css";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

const sameSymptom = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** Lleva el campo enfocado al centro cuando el teclado ya redujo la vista. */
function revealField(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return;
  const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => target.scrollIntoView?.({ block: "center", behavior: smooth ? "smooth" : "auto" }), 320);
}

/** Aviso fijo de SOS. Mismo texto que la hoja original; solo cambia el énfasis. */
export function SymptomsSosRow({ raised = false }: { raised?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="hs-sos" data-raised={raised || undefined}>
      <IonIcon icon={medkitOutline} className="hs-sos-icon" aria-hidden="true" />
      <p className="hs-sos-text">{t("Si es una urgencia, usa SOS.")}</p>
    </div>
  );
}

type Saved = { symptom: string; severity: SymptomSeverity };
type FormError = { kind: "missing" } | { kind: "save"; failure: SymptomSaveFailure };

export function HomeSymptomsReport({ owner, treatments, onSaved, onClose }: {
  owner: string;
  treatments: MedicationTreatment[];
  /** Se llama tras un envío correcto y con la misma sesión (p. ej. invalidar cachés). */
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { showToast } = useApp();
  const ids = useId();
  const online = useOnline();
  const [symptom, setSymptom] = useState("");
  const [severity, setSeverity] = useState<SymptomSeverity>("mild");
  const [treatmentId, setTreatmentId] = useState("");
  const [notes, setNotes] = useState("");
  // Medicamento y nota son opcionales: quedan tras un botón para que el formulario sea corto.
  const [extraOpen, setExtraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const operation = useRef<{ signature: string; body: EffectRequest } | null>(null);
  const symptomInput = useRef<HTMLIonInputElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // `false` al salir de la vista: un envío que termina después avisa con un toast.
  const shown = useRef(true);
  const valid = () => sessionUserId(getAccessToken()) === owner;

  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);
  useEffect(() => { if (saved) doneHeading.current?.focus(); }, [saved]);

  function pick(label: string) {
    if (saving) return;
    setSymptom((current) => (sameSymptom(current, label) ? "" : label));
    if (error?.kind === "missing") setError(null);
  }
  function pickByKey(event: KeyboardEvent, label: string) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    pick(label);
  }

  async function save() {
    if (saving || !valid()) return;
    if (!symptom.trim()) {
      setError({ kind: "missing" });
      void symptomInput.current?.setFocus();
      return;
    }
    const body = { treatmentId: treatmentId || null, symptom: symptom.trim(), severity, notes: notes.trim() || null };
    const signature = JSON.stringify(body);
    // Un reintento con los mismos datos reutiliza el id: el servidor no duplica el reporte.
    if (operation.current?.signature !== signature)
      operation.current = { signature, body: { ...body, clientRequestId: createMedicationRequestId() } };
    setSaving(true);
    setError(null);
    try {
      await reportMyEffect(owner, operation.current.body);
      if (!valid()) return;
      await onSaved();
      if (!valid()) return;
      // Si ya se salió de la vista (volver o SOS), la confirmación llega como toast.
      if (shown.current) setSaved({ symptom: body.symptom, severity });
      else showToast(t("Reporte guardado"), "ok");
    } catch (cause) {
      if (valid()) setError({ kind: "save", failure: classifySaveFailure(cause, navigator.onLine) });
    } finally {
      if (valid()) setSaving(false);
    }
  }

  function again() {
    operation.current = null;
    setSymptom("");
    setSeverity("mild");
    setTreatmentId("");
    setNotes("");
    setExtraOpen(false);
    setError(null);
    setSaved(null);
  }

  if (saved) {
    return (
      <section className="hs-done" aria-labelledby={`${ids}-done`}>
        <img src={heartArt} alt="" aria-hidden="true" className="hs-done-art" width={96} height={96} />
        <h3 id={`${ids}-done`} ref={doneHeading} tabIndex={-1}>{t("Reporte enviado")}</h3>
        <p className="hs-done-text" role="status">{t("Tu equipo de salud ya puede verlo.")}</p>
        <p className="hs-done-summary">
          <span>{saved.symptom}</span>
          <span aria-hidden="true">·</span>
          <span>{t(severityLabel(saved.severity))}</span>
        </p>
        {saved.severity === "severe" && <SymptomsSosRow raised />}
        <div className="hs-done-actions">
          <IonButton expand="block" className="hs-primary" onClick={onClose}>{t("Listo")}</IonButton>
          <IonButton fill="clear" className="hs-secondary" onClick={again}>{t("Registrar otro")}</IonButton>
        </div>
      </section>
    );
  }

  const missing = error?.kind === "missing";
  const hasExtra = Boolean(treatmentId || notes.trim());
  const selectedHint = SYMPTOM_SEVERITIES.find((option) => option.value === severity)?.hint ?? "";
  const failure = error?.kind === "save" ? error.failure : null;
  return (
    <form ref={form} className="hs-form" noValidate aria-busy={saving || undefined}
      onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <SymptomsSosRow />
      {!online && failure !== "offline" && (
        <p className="hs-notice" data-tone="offline" role="status">
          <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
          <span>{t("Estás sin conexión. Puedes llenar el reporte y enviarlo cuando vuelva la señal.")}</span>
        </p>
      )}

      <section className="hs-card" aria-labelledby={`${ids}-what`}>
        <h3 className="hs-step" id={`${ids}-what`}>{t("¿Qué sientes?")}</h3>
        <div className="hs-presets" role="group" aria-labelledby={`${ids}-what`}>
          {SYMPTOM_PRESETS.map((preset) => {
            const label = t(preset.label);
            const selected = sameSymptom(symptom, label);
            return (
              // Botón nativo: IonChip no refleja aria-pressed como atributo al actualizarse.
              <button key={preset.label} type="button" className="hs-chip" aria-pressed={selected} disabled={saving}
                onClick={() => pick(label)} onKeyDown={(event) => pickByKey(event, label)}>
                <IonIcon icon={selected ? checkmark : preset.icon} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="hs-field" data-invalid={missing || undefined}>
          {/* ion-input pone aria-invalid y aria-describedby en el <input> nativo con estas clases. */}
          <IonInput ref={symptomInput} label={t("Síntoma")} labelPlacement="stacked"
            placeholder={t("O escríbelo con tus palabras")} value={symptom} maxlength={200}
            autocapitalize="sentences" enterkeyhint="next" clearInput required disabled={saving}
            className={missing ? "ion-invalid ion-touched" : undefined} errorText={t("Elige o escribe qué sientes.")}
            onKeyDown={(event) => {
              // Enter no envía el formulario: pasa a la intensidad.
              if (event.key !== "Enter") return;
              event.preventDefault();
              form.current?.querySelector<HTMLInputElement>("input[type=radio]:checked")?.focus();
            }}
            onIonFocus={(event) => revealField(event.target)}
            onIonInput={(event) => {
              setSymptom(event.detail.value ?? "");
              if (missing) setError(null);
            }} />
        </div>
        {missing && <p className="hs-field-error" role="alert">{t("Elige o escribe qué sientes.")}</p>}
      </section>

      <fieldset className="hs-card hs-severity" disabled={saving}>
        <legend className="hs-step">{t("¿Qué tan fuerte es?")}</legend>
        <div className="hs-severity-options">
          {SYMPTOM_SEVERITIES.map((option) => (
            <label key={option.value} className="hs-severity-option" data-level={option.level}>
              <input type="radio" name={`${ids}-severity`} value={option.value}
                checked={severity === option.value} onChange={() => setSeverity(option.value)}
                aria-describedby={`${ids}-${option.value}-hint`} />
              <span className="hs-bars" aria-hidden="true"><i /><i /><i /></span>
              <span className="hs-severity-label">{t(option.label)}</span>
              <span className="hs-sr" id={`${ids}-${option.value}-hint`}>{t(option.hint)}</span>
            </label>
          ))}
        </div>
        {/* Solo la pista de la opción elegida: el lector ya la oye en cada opción. */}
        <p className="hs-severity-hint" aria-hidden="true">{t(selectedHint)}</p>
        {severity === "severe" && <SymptomsSosRow raised />}
      </fieldset>

      <section className="hs-card hs-extra" aria-label={t("Un poco más de contexto")}>
        {/* Botón nativo: ion-button copia aria-expanded al botón interno solo al montarse y no lo actualiza. */}
        <button type="button" className="hs-extra-toggle" aria-expanded={extraOpen} aria-controls={`${ids}-extra`}
          disabled={saving} onClick={() => setExtraOpen((open) => !open)}>
          <IonIcon icon={hasExtra ? checkmarkCircle : addCircleOutline} className="hs-extra-lead" aria-hidden="true" />
          <span className="hs-extra-label">{t(hasExtra
            ? "Medicamento o nota agregados"
            : treatments.length > 0 ? "Agregar medicamento o nota" : "Agregar una nota")}</span>
          <IonIcon icon={chevronDownOutline} className="hs-extra-chevron" aria-hidden="true" />
        </button>
        <div id={`${ids}-extra`} className="hs-extra-body" hidden={!extraOpen}>
          {extraOpen && treatments.length > 0 && (
            <div className="hs-field hs-field-rich">
              <InsightArt name="capsule" size="md" />
              <IonSelect label={t("Medicamento asociado (opcional)")} labelPlacement="stacked" value={treatmentId}
                interface="popover" disabled={saving} onIonChange={(event) => setTreatmentId(String(event.detail.value ?? ""))}>
                <IonSelectOption value="">{t("Sin medicamento asociado")}</IonSelectOption>
                {treatments.map((treatment) => (
                  <IonSelectOption key={treatment.id} value={treatment.id}>{treatment.name}</IonSelectOption>
                ))}
              </IonSelect>
            </div>
          )}
          {extraOpen && (
            <div className="hs-field hs-field-rich" data-multiline>
              <InsightArt name="team" size="md" />
              <IonTextarea label={t("Detalles (opcional)")} labelPlacement="stacked"
                placeholder={t("Por ejemplo: desde cuándo o qué estabas haciendo")} value={notes} maxlength={1000}
                counter rows={3} autoGrow autocapitalize="sentences" disabled={saving}
                onIonFocus={(event) => revealField(event.target)}
                onIonInput={(event) => setNotes(event.detail.value ?? "")} />
            </div>
          )}
        </div>
      </section>

      {failure && (
        <p className="hs-notice" data-tone={failure === "offline" ? "offline" : "error"} role="alert">
          <IonIcon icon={failure === "offline" ? cloudOfflineOutline : alertCircleOutline} aria-hidden="true" />
          <span>{t(SAVE_FAILURE_COPY[failure])}</span>
        </p>
      )}
      <p className="hs-team">
        <IonIcon icon={peopleOutline} aria-hidden="true" />
        <span>{t("Tu equipo de salud verá este reporte.")}</span>
      </p>
      <IonButton type="submit" expand="block" className="hs-primary" disabled={saving}>
        {saving && <IonSpinner name="crescent" className="hs-spinner" aria-hidden="true" />}
        {t(saving ? "Enviando…" : failure ? "Reintentar" : "Enviar reporte")}
      </IonButton>
    </form>
  );
}
