import { EmergencyContactsForm } from "../../../../components/EmergencyContactsForm";
import { emergencyContactsError, trimEmergencyContact } from "../../../../utils/emergencyContacts";
import { normalizeEmergencyPhone } from "../../../../utils/emergencyPhone";
import type { PatientEmergencyContact } from "../../../../utils/patientProfileApi";
import type { WizardExtraStep } from "./wizard-shared";

const started = (contact: PatientEmergencyContact) => Object.values(contact).some((value) => value.trim());

/**
 * Campo que corrige el error de emergencyContactsError, en el orden del
 * formulario: nombre, parentesco, celular y correo.
 */
function invalidField(contact: PatientEmergencyContact, prefix: string) {
  const { name, relationship, phone, email } = trimEmergencyContact(contact);
  if (!name || name.length > 200) return `${prefix}-name`;
  if (relationship.length > 100) return `${prefix}-relationship`;
  if (!phone || phone.length > 20 || !normalizeEmergencyPhone(phone)) return `${prefix}-cel`;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return `${prefix}-mail`;
  return undefined;
}

/**
 * AWA-110 · contactos de emergencia del cuestionario de membresía en una sola
 * pantalla: el principal completo (nombre, parentesco, celular con prefijo y
 * correo) y el opcional, que se despliega en la misma pantalla. Se valida con
 * emergencyContactsError y, al intentar continuar, el foco va al campo que
 * corrige el error.
 */
export function emergencyContactSteps({ primary, secondary, ...form }: {
  primary: PatientEmergencyContact;
  secondary: PatientEmergencyContact;
  onPrimaryChange: (value: PatientEmergencyContact) => void;
  onSecondaryChange: (value: PatientEmergencyContact) => void;
  prefix: string;
  disabled?: boolean;
}): WizardExtraStep[] {
  const error = emergencyContactsError(primary, secondary);
  const focus = !error ? undefined
    : invalidField(primary, form.prefix) ?? (started(secondary) ? invalidField(secondary, `${form.prefix}2`) : undefined);
  return [{
    key: "main",
    error,
    focus,
    content: <EmergencyContactsForm {...form} primary={primary} secondary={secondary} />,
  }];
}
