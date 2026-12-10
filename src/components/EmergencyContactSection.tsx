import { useEffect, useState } from "react";
import { IonButton } from "@ionic/react";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n/I18nContext";
import { localizedError } from "../utils/localizedError";
import {
  contactFromProfile,
  emergencyContactsError,
  trimEmergencyContact,
} from "../utils/emergencyContacts";
import { updateMyPatientProfile } from "../utils/patientProfileApi";
import { EmergencyContactsForm } from "./EmergencyContactsForm";

/**
 * Contacto de emergencia editable post-onboarding (mismo JSON
 * {name, relationship, phone, email} del onboarding). Es el destinatario real
 * de la alerta SOS (llamada, SMS y correo): sin esta tarjeta, un paciente que
 * ya pasó el onboarding no podía agregar/corregir el correo y el canal de
 * correo quedaba SinDestino para siempre.
 * Reglas del backend espejadas antes de enviar: nombre exige teléfono; un
 * correo solo (sin nombre ni teléfono) no persiste el contacto.
 */
export function EmergencyContactSection({ prefix = "pf-emg", headingId, onSaved }: {
  /** Prefijo de ids de los campos; único por pantalla. */
  prefix?: string;
  /** Id del título, para que una hoja lo use como su nombre accesible. */
  headingId?: string;
  /** Tras guardar y refrescar el perfil (p. ej. cerrar la hoja de Inicio). */
  onSaved?: () => void;
} = {}) {
  const { user, showToast, refreshPatientProfile } = useApp();
  const i18n = useI18n();
  const { t } = i18n;
  const [primary, setPrimary] = useState(() => contactFromProfile(user, 1));
  const [secondary, setSecondary] = useState(() => contactFromProfile(user, 2));
  const [saving, setSaving] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  useEffect(() => {
    setPrimary({
      name: user.fam1Nombre ?? "",
      relationship: user.fam1Parentesco ?? "",
      phone: user.fam1Cel ?? "",
      email: user.fam1Email ?? "",
    });
    setSecondary({
      name: user.fam2Nombre ?? "",
      relationship: user.fam2Parentesco ?? "",
      phone: user.fam2Cel ?? "",
      email: user.fam2Email ?? "",
    });
  }, [
    user.fam1Nombre,
    user.fam1Parentesco,
    user.fam1Cel,
    user.fam1Email,
    user.fam2Nombre,
    user.fam2Parentesco,
    user.fam2Cel,
    user.fam2Email,
  ]);
  const dirty =
    JSON.stringify(primary) !== JSON.stringify(contactFromProfile(user, 1)) ||
    JSON.stringify(secondary) !== JSON.stringify(contactFromProfile(user, 2));
  const save = async () => {
    if (saving) return;
    const error = emergencyContactsError(primary, secondary);
    if (error) {
      setContactError(error);
      return;
    }
    setContactError(null);
    setSaving(true);
    const first = trimEmergencyContact(primary);
    try {
      await updateMyPatientProfile({
        dateOfBirth: user.dob || null,
        email: user.email,
        phone: user.celular,
        emergencyName: first.name,
        emergencyRelationship: first.relationship,
        emergencyPhone: first.phone,
        emergencyEmail: first.email,
        secondaryEmergencyContact: trimEmergencyContact(secondary),
        insurerId: user.seguro || null,
        memberId: user.poliza,
      });
      await refreshPatientProfile();
      showToast(t("Contacto de emergencia actualizado"), "ok");
      onSaved?.();
    } catch (err) {
      showToast(
        localizedError(
          err,
          i18n,
          "No se pudo actualizar el contacto de emergencia",
        ),
        "err",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="pf-contact" style={{ marginTop: 18 }}>
      <h3 id={headingId}>{t("Contacto de emergencia")}</h3>
      <EmergencyContactsForm
        prefix={prefix}
        primary={primary}
        secondary={secondary}
        onPrimaryChange={(value) => {
          setContactError(null);
          setPrimary(value);
        }}
        onSecondaryChange={(value) => {
          setContactError(null);
          setSecondary(value);
        }}
        disabled={saving}
      />
      {contactError && (
        <p role="alert" className="emergency-contact-error">
          {t(contactError)}
        </p>
      )}
      <IonButton
        expand="block"
        className="bt bt-primary"
        disabled={saving || !dirty}
        onClick={() => void save()}
      >
        {saving ? t("Guardando…") : t("Guardar contacto de emergencia")}
      </IonButton>
    </div>
  );
}
