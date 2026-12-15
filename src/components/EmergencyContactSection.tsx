import { useEffect, useState } from "react";
import { IonAccordion, IonAccordionGroup, IonButton, IonIcon, IonItem, IonLabel } from "@ionic/react";
import { peopleOutline, personOutline, shieldCheckmarkOutline, trashOutline } from "ionicons/icons";
import { EmergencyContactFields } from "./EmergencyContactFields";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n/I18nContext";
import { localizedError } from "../utils/localizedError";
import {
  contactFromProfile,
  emergencyContactsError,
  emptyEmergencyContact,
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
export function EmergencyContactSection({ prefix = "pf-emg", headingId, onSaved, collapsible = false }: {
  collapsible?: boolean;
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
  const [expanded, setExpandedId] = useState<string>();
  // Montar cada formulario al abrirlo y mantener su país y borrador al plegar.
  const [visited, setVisited] = useState<string[]>([]);
  const setExpanded = (id?: string | string[]) => {
    if (Array.isArray(id)) return;
    setExpandedId(id);
    if (id) setVisited((ids) => ids.includes(id) ? ids : [...ids, id]);
  };
  const [invalidSlot, setInvalidSlot] = useState<string>();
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
    const primaryError = collapsible ? emergencyContactsError(primary, emptyEmergencyContact()) : null;
    const error = primaryError ?? emergencyContactsError(primary, secondary);
    if (error) {
      setContactError(error);
      if (collapsible) {
        const slot = primaryError ? "primary" : "secondary";
        setInvalidSlot(slot);
        setExpanded(slot);
        requestAnimationFrame(() => document.getElementById(`${prefix}-${slot}-error`)?.scrollIntoView?.({ block: "center" }));
      }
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
  const saveButton = (
    <IonButton
      expand="block"
      className="bt bt-primary"
      disabled={saving || !dirty}
      onClick={() => void save()}
    >
      {saving ? t("Guardando…") : t("Guardar contacto de emergencia")}
    </IonButton>
  );
  if (collapsible) {
    const slots = [
      { id: "primary", label: "Contacto principal", hint: "Tu primera persona de apoyo", contact: primary, set: setPrimary, icon: personOutline },
      { id: "secondary", label: "Contacto opcional", hint: "Añadir contacto opcional", contact: secondary, set: setSecondary, icon: peopleOutline },
    ];
    return (
      <section className="pf-emergency" aria-labelledby={headingId ?? `${prefix}-title`}>
        <h2 className="pf-subheading" id={headingId ?? `${prefix}-title`}>
          <IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />
          {t("Contacto de emergencia")}
        </h2>
        <p className="pf-emergency-note">
          {t("Si activas SOS, avisaremos a tus contactos registrados por llamada y SMS. También por correo si lo registras.")}
        </p>
        <IonAccordionGroup
          value={expanded}
          onIonChange={event => {
            if (event.target === event.currentTarget) setExpanded(event.detail.value);
          }}
        >
          {slots.map(({ id, label, hint, contact, set, icon }) => {
            const first = id === "primary";
            const filled = Object.values(contact).some(value => value.trim());
            const error = invalidSlot === id && contactError;
            return (
              <IonAccordion key={id} value={id} disabled={saving}>
                <IonItem slot="header" lines="none" data-vita-read="true"
                  aria-label={t(label)} aria-expanded={expanded === id} aria-disabled={saving}>
                  <IonIcon icon={icon} slot="start" aria-hidden="true" />
                  <IonLabel className="ion-text-wrap">
                    <h3>{t(label)}</h3>
                    <p>{contact.name.trim() || t(hint)}</p>
                  </IonLabel>
                </IonItem>
                <div slot="content">
                  {error && <p role="alert" id={`${prefix}-${id}-error`} className="emergency-contact-error">{t(error)}</p>}
                  {visited.includes(id) && (
                    <EmergencyContactFields
                      prefix={first ? prefix : `${prefix}2`}
                      value={contact}
                      onChange={value => { setContactError(null); set(value); }}
                      disabled={saving}
                      required={first || filled}
                      countryLabel={first ? "País del contacto principal" : "País del contacto opcional"}
                    />
                  )}
                  {!first && filled && (
                    <IonButton fill="clear" className="emergency-contact-remove" disabled={saving}
                      onClick={() => {
                        setSecondary(emptyEmergencyContact());
                        setContactError(null);
                        setExpanded(undefined);
                      }}>
                      <IonIcon slot="start" icon={trashOutline} aria-hidden="true" />
                      {t("Quitar contacto opcional")}
                    </IonButton>
                  )}
                </div>
              </IonAccordion>
            );
          })}
        </IonAccordionGroup>
        {saveButton}
      </section>
    );
  }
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
      {saveButton}
    </div>
  );
}
