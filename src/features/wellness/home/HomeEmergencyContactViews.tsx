import { IonButton, IonIcon } from "@ionic/react";
import {
  callOutline,
  cloudOfflineOutline,
  createOutline,
  mailOutline,
  notificationsOutline,
  personAddOutline,
  shieldCheckmarkOutline,
} from "ionicons/icons";
import { useT } from "../../../i18n/I18nContext";
import { sanitizePhoneNumber } from "../../../utils/nativeDialer";
import type { PatientEmergencyContact } from "../../../utils/patientProfileApi";
import { formatEmergencyPhone, isContactComplete } from "./home-emergency-contact";

/**
 * Vistas de la hoja "Contacto de emergencia" de Inicio. Son presentacionales:
 * reciben el contacto ya leído del perfil y no guardan nada. El guardado vive
 * en `EmergencyContactSection` (mismo payload que Perfil).
 */

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1))
    .map(part => Array.from(part)[0] ?? "");
  return letters.join("").toLocaleUpperCase();
}

export function EmergencyEmptyState({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  return (
    <div className="hm2-emg-view hm2-emg-empty">
      <div className="hm2-emg-empty-art" aria-hidden="true">
        <span className="hm2-emg-empty-ring" />
        <span className="hm2-emg-empty-core"><IonIcon icon={personAddOutline} /></span>
      </div>
      <div className="hm2-emg-empty-copy">
        <p className="hm2-emg-lead">{t("¿A quién avisamos si activas SOS?")}</p>
        <p className="hm2-emg-body">{t("Elige a una persona de confianza que pueda ayudarte rápido.")}</p>
      </div>
      <ul className="hm2-emg-points">
        <li>
          <span className="hm2-emg-point-icon" aria-hidden="true"><IonIcon icon={notificationsOutline} /></span>
          <span>{t("Si activas SOS, avisaremos a tus contactos registrados por llamada y SMS. También por correo si lo registras.")}</span>
        </li>
        <li>
          <span className="hm2-emg-point-icon" aria-hidden="true"><IonIcon icon={createOutline} /></span>
          <span>{t("Puedes cambiarlo cuando quieras, aquí o en tu perfil.")}</span>
        </li>
      </ul>
      <IonButton expand="block" className="hm2-emg-primary" onClick={onAdd}>
        <IonIcon slot="start" icon={personAddOutline} aria-hidden="true" />
        {t("Agregar contacto")}
      </IonButton>
    </div>
  );
}

function ContactCard({ contact, label, onCall, compact = false }: {
  contact: PatientEmergencyContact; label: string; onCall: (phone: string) => void; compact?: boolean;
}) {
  const t = useT();
  const name = contact.name.trim();
  const relationship = contact.relationship.trim();
  const email = contact.email.trim();
  const callable = Boolean(sanitizePhoneNumber(contact.phone));
  const callButton = callable && (
    <IonButton fill="clear" className={compact ? "hm2-emg-call hm2-emg-call--icon" : "hm2-emg-call"}
      onClick={() => onCall(contact.phone)} aria-label={t("Llamar a {name}", { name })}>
      <IonIcon slot={compact ? "icon-only" : "start"} icon={callOutline} aria-hidden="true" />
      {!compact && t("Llamar")}
    </IonButton>
  );
  if (compact) {
    return (
      <article className="hm2-emg-card hm2-emg-card--compact" aria-label={`${label}: ${name}`}>
        <div className="hm2-emg-person">
          <span className="hm2-emg-avatar" aria-hidden="true">{initials(name)}</span>
          <div className="hm2-emg-person-text">
            <p className="hm2-emg-eyebrow">{label}{relationship && <> · {t(relationship)}</>}</p>
            <p className="hm2-emg-name">{name}</p>
            <p dir="ltr" className="hm2-emg-phone hm2-emg-phone--inline">
              <span className="hm2-emg-sr">{t("Celular")}: </span>{formatEmergencyPhone(contact.phone)}
            </p>
          </div>
          {callButton}
        </div>
      </article>
    );
  }
  return (
    <article className="hm2-emg-card" aria-label={`${label}: ${name}`}>
      <div className="hm2-emg-person">
        <span className="hm2-emg-avatar" aria-hidden="true">{initials(name)}</span>
        <div className="hm2-emg-person-text">
          <p className="hm2-emg-eyebrow">{label}</p>
          <p className="hm2-emg-name">{name}</p>
          {relationship && <p className="hm2-emg-relationship">{t(relationship)}</p>}
        </div>
      </div>
      <dl className="hm2-emg-details">
        <div>
          <dt><IonIcon icon={callOutline} aria-hidden="true" /><span className="hm2-emg-sr">{t("Celular")}</span></dt>
          <dd dir="ltr" className="hm2-emg-phone">{formatEmergencyPhone(contact.phone)}</dd>
        </div>
        {email && <div>
          <dt><IonIcon icon={mailOutline} aria-hidden="true" /><span className="hm2-emg-sr">{t("Correo")}</span></dt>
          <dd className="hm2-emg-email">{email}</dd>
        </div>}
      </dl>
      {callButton}
    </article>
  );
}

export function EmergencyContactSummary({ primary, secondary, onEdit, onCall }: {
  primary: PatientEmergencyContact;
  secondary: PatientEmergencyContact;
  onEdit: () => void;
  onCall: (phone: string) => void;
}) {
  const t = useT();
  const hasSecondary = isContactComplete(secondary);
  return (
    <div className="hm2-emg-view hm2-emg-summary" tabIndex={-1}
      role="region" aria-label={t("Contacto de emergencia")} data-vita-section="contact">
      <p className="hm2-emg-status">
        <span className="hm2-emg-status-dot" aria-hidden="true"><IonIcon icon={shieldCheckmarkOutline} /></span>
        {hasSecondary
          ? t("Ambos reciben tu alerta SOS por llamada y SMS, y por correo si lo registraste.")
          : primary.email.trim()
            ? t("Esta persona recibe tu alerta SOS por llamada, SMS y correo.")
            : t("Esta persona recibe tu alerta SOS por llamada y SMS.")}
      </p>
      <ContactCard contact={primary} label={t("Contacto principal")} onCall={onCall} />
      {hasSecondary && <ContactCard contact={secondary} label={t("Contacto opcional")} onCall={onCall} compact />}
      {!primary.email.trim() && <p className="hm2-emg-hint">{t("Agrega un correo a tu contacto principal para que la alerta también le llegue por ahí.")}</p>}
      <IonButton expand="block" className="hm2-emg-primary" onClick={onEdit}>
        <IonIcon slot="start" icon={createOutline} aria-hidden="true" />
        {hasSecondary ? t("Editar contactos") : t("Editar o añadir contacto")}
      </IonButton>
      <p className="hm2-emg-footnote">{t("Llamar abre el marcador de tu teléfono. Úsalo para confirmar que el número es correcto.")}</p>
    </div>
  );
}

export function EmergencyOfflineNote() {
  const t = useT();
  return (
    <p className="hm2-emg-offline" role="status">
      <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
      {t("Sin conexión. Podrás guardar los cambios cuando vuelvas a tener internet.")}
    </p>
  );
}
