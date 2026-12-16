import { IonButton, IonIcon, IonInput, IonSelect, IonSelectOption } from "@ionic/react";
import { alertCircleOutline } from "ionicons/icons";
import { useEffect, useRef } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitalCaptureState } from "./useVitalCapture";
import { VITAL_METRICS, VITAL_SOURCES } from "./vitals-store";
import type { VitalMetric } from "./vitals-store";

/** Hoja de registro: la cifra manda; origen y nota quedan debajo. */
export function VitalCaptureSheet({ metric, unit, server, blocked, capture, open, onClose }: {
  metric: VitalMetric;
  unit: string;
  server: boolean;
  blocked: boolean;
  capture: VitalCaptureState;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const field = useRef<HTMLIonInputElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  const label = t(VITAL_METRICS[metric].label);
  const { pending } = capture;
  useEffect(() => { if (capture.failure) failure.current?.focus(); }, [capture.failure]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || blocked) return;
    if (await capture.save()) onClose();
    else void field.current?.setFocus?.();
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
        <div className="wv-capture-value" data-invalid={capture.primaryInvalid ? "" : undefined}
          style={{ "--wv-chars": Math.max(1, capture.raw.length) } as CSSProperties}
          onClick={() => { void field.current?.setFocus?.(); }}>
          <IonInput ref={field} name="vital-value" type="text" inputmode="numeric" enterkeyhint="done" required
            aria-label={t("{measurement} ({unit})", { measurement: label, unit })} placeholder="0" maxlength={6}
            value={capture.raw} disabled={pending}
            className={capture.primaryInvalid ? "ion-invalid ion-touched" : undefined}
            onIonInput={event => {
              const typed = event.detail.value ?? "";
              const digits = typed.replace(/[^\d.,]/g, "");
              if (digits !== typed) event.target.value = digits;
              capture.setRaw(digits);
            }} />
          <span aria-hidden="true">{unit}</span>
        </div>
        {capture.primaryInvalid && (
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
