import { IonButton, IonIcon, IonInput, IonSelect, IonSelectOption } from "@ionic/react";
import { alertCircleOutline } from "ionicons/icons";
import { useEffect, useRef } from "react";
import type { InputInputEventDetail, IonInputCustomEvent } from "@ionic/core";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitalCaptureState } from "./useVitalCapture";
import { VITAL_METRICS, VITAL_SOURCES } from "./vitals-store";
import type { VitalMetric } from "./vitals-store";

/** Hoja de registro: la cifra manda; origen y nota quedan debajo. */
export function VitalCaptureSheet({ metric, unit, shownUnit, server, blocked, capture, open, onClose }: {
  metric: VitalMetric;
  /** Unidad en la que se guarda; puede no ser la que se muestra. */
  unit: string;
  shownUnit: string;
  server: boolean;
  blocked: boolean;
  capture: VitalCaptureState;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const field = useRef<HTMLIonInputElement>(null);
  const secondField = useRef<HTMLIonInputElement>(null);
  /** Largo ya escrito, sin esperar al render: se teclea más rápido que React. */
  const typedLength = useRef(0);
  const failure = useRef<HTMLParagraphElement>(null);
  const label = t(VITAL_METRICS[metric].label);
  const { pending, pressure } = capture;
  const invalid = capture.primaryInvalid || capture.secondaryInvalid;
  useEffect(() => { if (capture.failure) failure.current?.focus(); }, [capture.failure]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || blocked) return;
    if (await capture.save()) onClose();
    // El foco vuelve a la cifra que hay que corregir.
    else void (pressure && capture.value !== null && capture.value > 0 ? secondField : field).current?.setFocus?.();
  }

  /** Solo cifras, también con teclado externo o dictado. */
  function typed(event: IonInputCustomEvent<InputInputEventDetail>) {
    const raw = event.detail.value ?? "";
    // El signo se conserva para que la validación lo vea: «-5» no se vuelve 5.
    const digits = raw.replace(/[^\d.,-]/g, "");
    if (digits !== raw) event.target.value = digits;
    return digits;
  }

  // «Listo» en un campo secundario cierra el teclado; guardar es siempre el botón.
  function closeKeyboard(event: KeyboardEvent<HTMLIonInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void event.currentTarget.getInputElement().then(input => input.blur());
  }

  return (
    <PatientSheet className="wv-sheet" heading={t("Registrar medición")} headingId="wv-capture-title"
      isOpen={open} onRequestClose={onClose} onDidDismiss={onClose}
      onDidPresent={() => { void field.current?.setFocus?.(); }}>
      <form className="wv-form wv-capture" noValidate onSubmit={submit} data-metric={metric}>
        <p className="wv-capture-name" aria-hidden="true">{label}</p>
        <div className="wv-capture-value" data-invalid={invalid ? "" : undefined} data-pair={pressure ? "" : undefined}
          style={{ "--wv-chars": Math.max(1, capture.raw.length) + (pressure ? Math.max(1, capture.secondRaw.length) : 0) } as CSSProperties}
          onClick={event => { if (event.target === event.currentTarget) void field.current?.setFocus?.(); }}>
          <div className="wv-capture-field" style={{ "--wv-own": Math.max(1, capture.raw.length) } as CSSProperties}>
            <IonInput ref={field} name="vital-value" type="text" inputmode={metric === "heartRate" || metric === "steps" ? "numeric" : "decimal"}
              enterkeyhint={pressure ? "next" : "done"} required
              aria-label={t("{measurement} ({unit})", { measurement: pressure ? t("Sistólica") : label, unit })} placeholder="0" maxlength={7}
              value={capture.raw} disabled={pending}
              className={capture.primaryInvalid ? "ion-invalid ion-touched" : undefined}
              onKeyDown={event => {
                if (!pressure || event.key !== "Enter") return;
                event.preventDefault();
                void secondField.current?.setFocus?.();
              }}
              onIonInput={event => {
                const digits = typed(event);
                // El teclado numérico de iOS no tiene «Siguiente»: con tres cifras pasa solo.
                if (pressure && !capture.secondRaw && digits.length > typedLength.current && /^\d{3}$/.test(digits)) void secondField.current?.setFocus?.();
                typedLength.current = digits.length;
                capture.setRaw(digits);
              }} />
            {pressure && <span aria-hidden="true">{t("Sistólica")}</span>}
          </div>
          {pressure && <>
            <i aria-hidden="true">/</i>
            <div className="wv-capture-field" style={{ "--wv-own": Math.max(1, capture.secondRaw.length) } as CSSProperties}>
              <IonInput ref={secondField} name="vital-diastolic" type="text" inputmode="decimal" enterkeyhint="done" required
                aria-label={t("{measurement} ({unit})", { measurement: t("Diastólica"), unit })} placeholder="0" maxlength={7}
                value={capture.secondRaw} disabled={pending}
                className={capture.secondaryInvalid ? "ion-invalid ion-touched" : undefined}
                onIonInput={event => capture.setSecondRaw(typed(event))} />
              <span aria-hidden="true">{t("Diastólica")}</span>
            </div>
          </>}
          <span className="wv-capture-unit" aria-hidden="true">{unit}</span>
        </div>
        {shownUnit !== unit && <p className="wv-capture-hint">{t("Anótala en {unit}.", { unit })}</p>}
        {invalid && (
          <p className="wv-capture-error" role="alert">
            <IonIcon icon={alertCircleOutline} aria-hidden="true" />{capture.validation}
          </p>
        )}
        {capture.failure && (
          <p className="wv-capture-error" role="alert" ref={failure} tabIndex={-1}>
            <IonIcon icon={alertCircleOutline} aria-hidden="true" />{capture.failure}
          </p>
        )}
        <div className="wv-capture-more">
          <IonSelect label={t("Origen")} aria-label={t("Origen de la medición")} value={capture.source} disabled={pending}
            interface="popover" onIonChange={event => capture.setSource(event.detail.value)}>
            {Object.entries(VITAL_SOURCES).map(([id, name]) => (
              <IonSelectOption key={id} value={id}>{t(name)}</IonSelectOption>
            ))}
          </IonSelect>
          {server && capture.source !== "manual" && (
            <IonInput name="vital-device" label={t("Dispositivo")} placeholder={t("Opcional")} maxlength={120} value={capture.device} disabled={pending}
              enterkeyhint="done" onKeyDown={closeKeyboard} onIonInput={event => capture.setDevice(event.detail.value ?? "")} />
          )}
          {server && (
            <IonInput name="vital-note" label={t("Nota")} placeholder={t("Opcional")} maxlength={600}
              value={capture.note} disabled={pending} enterkeyhint="done"
              autocapitalize="sentences" onKeyDown={closeKeyboard}
              onIonInput={event => capture.setNote(event.detail.value ?? "")} />
          )}
        </div>
        <IonButton className="wv-cta" expand="block" type="submit" disabled={pending || blocked}>
          {t(pending ? "Guardando…" : "Guardar medición")}
        </IonButton>
      </form>
    </PatientSheet>
  );
}
