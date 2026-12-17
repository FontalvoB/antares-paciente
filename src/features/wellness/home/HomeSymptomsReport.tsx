import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  IonButton,
  IonIcon,
  IonInput,
  IonSpinner,
  IonTextarea,
} from "@ionic/react";
import {
  add,
  addCircleOutline,
  alertCircleOutline,
  checkmark,
  checkmarkCircle,
  chevronDownOutline,
  cloudOfflineOutline,
  medkitOutline,
  peopleOutline,
  removeCircleOutline,
} from "ionicons/icons";
// Objeto del propio módulo: el corazón 3D es de Programa.
import symptomsArt from "../../../assets/quick-access/quick-symptoms.webp";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { createMedicationRequestId, type MedicationTreatment } from "../../../utils/medicationsApi";
import { reportMyEffect, type EffectRequest } from "../../../utils/medicationMonitoringApi";
import {
  PRESET_NAMES,
  SAVE_FAILURE_COPY,
  SYMPTOM_LIST_COPY,
  SYMPTOM_MAX_LENGTH,
  SYMPTOM_PRESETS,
  SYMPTOM_SEVERITIES,
  addSymptom,
  classifySaveFailure,
  cleanSymptom,
  customSymptoms,
  joinSymptoms,
  presetFor,
  sameSymptom,
  severityLabel,
  symptomListProblem,
  toggleSymptomIn,
  type SymptomListProblem,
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
type FormError = { kind: "list"; problem: SymptomListProblem } | { kind: "save"; failure: SymptomSaveFailure };

/**
 * AWA-246: varios síntomas por reporte. Los atajos y los síntomas propios son
 * chips de selección múltiple; el campo de texto agrega uno nuevo (y lo que
 * quede escrito al enviar también cuenta). Se envía `symptoms` y, para un
 * servidor anterior, `symptom` con la lista unida (≤200 caracteres).
 *
 * Vita (visible.ts) solo pulsa los atajos (`button.hs-chip[aria-pressed]`).
 * Los chips con texto propio de la persona y «Agregar» llevan
 * `data-vita-untrusted`: Vita no los ve ni los pulsa.
 */
export function HomeSymptomsReport({ owner, treatments, known, onSaved, onClose, onSeeReports }: {
  owner: string;
  treatments: MedicationTreatment[];
  /** Síntomas que la persona ya reportó (`knownSymptoms` del resumen), si llegaron. */
  known?: readonly string[];
  /** Se llama tras un envío correcto y con la misma sesión (p. ej. invalidar cachés). */
  onSaved: () => Promise<void>;
  onClose: () => void;
  /** Tras enviar, lleva a la pestaña Reportes. */
  onSeeReports?: () => void;
}) {
  const { t } = useI18n();
  const { showToast } = useApp();
  const ids = useId();
  const online = useOnline();
  const [selected, setSelected] = useState<string[]>([]);
  // Síntomas propios agregados en esta visita (se suman a los ya conocidos).
  const [added, setAdded] = useState<string[]>([]);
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

  const presetLabels = SYMPTOM_PRESETS.map((preset) => t(preset.label));
  // Un texto igual a un atajo (en cualquiera de los dos idiomas) se guarda como el atajo.
  const canonical = (text: string) => {
    const value = cleanSymptom(text);
    const preset = presetFor(value) ?? SYMPTOM_PRESETS.find((item) => sameSymptom(t(item.label), value));
    return preset ? t(preset.label) : value;
  };
  const own = customSymptoms([...added, ...(known ?? [])], [...PRESET_NAMES, ...presetLabels]);
  const isSelected = (label: string) => selected.some((item) => sameSymptom(item, label));

  /** Cambia la selección si cabe en el contrato; si no, explica por qué. */
  function select(next: string[]) {
    const problem = symptomListProblem(next);
    if (problem && problem !== "missing" && next.length > selected.length) {
      setError({ kind: "list", problem });
      return false;
    }
    setSelected(next);
    if (error?.kind === "list") setError(null);
    return true;
  }
  function pick(label: string) {
    if (saving) return;
    select(toggleSymptomIn(selected, label));
  }
  function addTyped() {
    if (saving || !cleanSymptom(symptom)) return;
    const value = canonical(symptom);
    if (isSelected(value)) {
      setSymptom("");
      return;
    }
    if (!select(addSymptom(selected, value))) return;
    if (!presetLabels.some((label) => sameSymptom(label, value))) setAdded((list) => addSymptom(list, value));
    setSymptom("");
  }
  function pickByKey(event: KeyboardEvent, label: string) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    pick(label);
  }

  async function save() {
    if (saving || !valid()) return;
    // Lo que quedó escrito sin «Agregar» también se envía.
    const symptoms = cleanSymptom(symptom) ? addSymptom(selected, canonical(symptom)) : selected;
    const problem = symptomListProblem(symptoms);
    if (problem) {
      setError({ kind: "list", problem });
      if (problem === "missing") void symptomInput.current?.setFocus();
      return;
    }
    const body = {
      treatmentId: treatmentId || null, symptom: joinSymptoms(symptoms), symptoms, severity, notes: notes.trim() || null,
    };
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
    setSelected([]);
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
        <img src={symptomsArt} alt="" aria-hidden="true" className="hs-done-art" width={96} height={96} />
        <h3 id={`${ids}-done`} ref={doneHeading} tabIndex={-1}>{t("Reporte enviado")}</h3>
        <p className="hs-done-text" role="status">{t("Tu equipo de salud ya puede verlo.")}</p>
        <p className="hs-done-summary">
          {/* Espacio duro y bloque sin cortes: «· Moderado» nunca queda solo al inicio de una línea. */}
          <span>{saved.symptom}</span>{" "}
          <span className="hs-done-severity">
            <span aria-hidden="true">·</span> <span>{t(severityLabel(saved.severity))}</span>
          </span>
        </p>
        {saved.severity === "severe" && <SymptomsSosRow raised />}
        <div className="hs-done-actions">
          <IonButton expand="block" className="hs-primary" onClick={onClose}>{t("Listo")}</IonButton>
          <IonButton fill="clear" className="hs-secondary" onClick={again}>{t("Registrar otro")}</IonButton>
          {onSeeReports && (
            <IonButton fill="clear" className="hs-secondary" onClick={() => { again(); onSeeReports(); }}>{t("Ver mis reportes")}</IonButton>
          )}
        </div>
      </section>
    );
  }

  const listProblem = error?.kind === "list" ? error.problem : null;
  const missing = listProblem === "missing";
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

      <section className="hs-card hs-what" aria-labelledby={`${ids}-what`}>
        <div className="hs-step-row">
          <h3 className="hs-step" id={`${ids}-what`}>{t("¿Qué sientes?")}</h3>
          {/* Cuántos van: se anuncia al marcar o quitar sin mover el foco. */}
          <p className="hs-count" aria-live="polite">
            {selected.length > 0 && t(selected.length === 1 ? "1 elegido" : "{count} elegidos", { count: String(selected.length) })}
          </p>
        </div>
        <p className="hs-step-hint" id={`${ids}-what-hint`}>{t("Elige todos los que sientas.")}</p>
        <div className="hs-presets" role="group" aria-labelledby={`${ids}-what`} aria-describedby={`${ids}-what-hint`}>
          {SYMPTOM_PRESETS.map((preset) => {
            const label = t(preset.label);
            const pressed = isSelected(label);
            return (
              // Botón nativo: IonChip no refleja aria-pressed como atributo al actualizarse.
              <button key={preset.label} type="button" className="hs-chip" aria-pressed={pressed} disabled={saving}
                onClick={() => pick(label)} onKeyDown={(event) => pickByKey(event, label)}>
                <IonIcon icon={pressed ? checkmark : preset.icon} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        {own.length > 0 && (
          <>
            <p className="hs-own-label" id={`${ids}-own`}>{t("Tus síntomas")}</p>
            <div className="hs-presets hs-own" role="group" aria-labelledby={`${ids}-own`}>
              {own.map((label) => {
                const pressed = isSelected(label);
                return (
                  // Texto propio de la persona: fuera del alcance de Vita.
                  <button key={label.toLocaleLowerCase()} type="button" className="hs-chip" data-vita-untrusted
                    aria-pressed={pressed} disabled={saving}
                    onClick={() => pick(label)} onKeyDown={(event) => pickByKey(event, label)}>
                    {pressed && <IonIcon icon={checkmark} aria-hidden="true" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div className="hs-add-row">
        <div className="hs-field" data-invalid={missing || undefined}>
          {/* ion-input pone aria-invalid y aria-describedby en el <input> nativo con estas clases. */}
          <IonInput ref={symptomInput} label={t("Síntoma")} labelPlacement="stacked"
            placeholder={t("Escribe otro")} value={symptom} maxlength={SYMPTOM_MAX_LENGTH}
            autocapitalize="sentences" enterkeyhint="next" clearInput required disabled={saving}
            className={missing ? "ion-invalid ion-touched" : undefined} errorText={t("Elige o escribe qué sientes.")}
            onKeyDown={(event) => {
              // Enter nunca envía el formulario: con texto lo agrega como ficha y deja
              // el campo listo para otro; vacío, pasa a la intensidad.
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (cleanSymptom(symptom)) addTyped();
              else form.current?.querySelector<HTMLInputElement>(".hs-severity input[type=radio]:checked")?.focus();
            }}
            onIonFocus={(event) => revealField(event.target)}
            onIonInput={(event) => {
              setSymptom(event.detail.value ?? "");
              if (missing) setError(null);
            }} />
        </div>
        <IonButton className="hs-add" data-vita-untrusted=""
          disabled={saving || !cleanSymptom(symptom)} onClick={addTyped}>
          <IonIcon icon={add} slot="start" aria-hidden="true" />
          {t("Agregar")}
        </IonButton>
        </div>
        {listProblem && <p className="hs-field-error" role="alert">{t(SYMPTOM_LIST_COPY[listProblem])}</p>}
      </section>

      <fieldset className="hs-card hs-severity" disabled={saving}>
        <legend className="hs-step">{t(selected.length > 1 ? "¿Qué tan fuerte es, en general?" : "¿Qué tan fuerte es?")}</legend>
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
            // AWA-237: fichas de opción única en lugar del desplegable; los nombres
            // completos (con su dosis) caben en varias líneas, nunca se recortan.
            <fieldset className="hs-meds" disabled={saving}>
              <legend className="hs-meds-label">
                <InsightArt name="capsule" size="sm" />
                <span>{t("Medicamento asociado (opcional)")}</span>
              </legend>
              <div className="hs-meds-options">
                {[{ id: "", name: t("Ninguno") }, ...treatments].map((treatment) => {
                  const checked = treatmentId === treatment.id;
                  return (
                    <label key={treatment.id || "none"} className="hs-chip hs-med" data-checked={checked || undefined}
                      data-none={treatment.id === "" || undefined}>
                      <input type="radio" name={`${ids}-treatment`} value={treatment.id} checked={checked}
                        onChange={() => setTreatmentId(treatment.id)} />
                      <IonIcon icon={checked ? checkmark : treatment.id === "" ? removeCircleOutline : medkitOutline} aria-hidden="true" />
                      <span>{treatment.name}</span>
                    </label>
                  );
                })}
              </div>
              <p className="hs-meds-note">{t("Elegirlo al reportar no significa que sea la causa.")}</p>
            </fieldset>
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
