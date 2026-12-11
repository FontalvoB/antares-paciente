import { splitEmergencyPhone } from "../../../utils/emergencyPhone";
import type { PatientEmergencyContact } from "../../../utils/patientProfileApi";

/** Un contacto se puede usar en SOS cuando tiene nombre y teléfono. */
export function isContactComplete(contact: PatientEmergencyContact): boolean {
  return Boolean(contact.name.trim() && contact.phone.trim());
}

/** "+57 300 123 4567" / "+1 555 123 4567"; otros países se muestran tal cual. */
export function formatEmergencyPhone(phone: string): string {
  const { country, number } = splitEmergencyPhone(phone);
  const digits = number.replace(/\D/g, "");
  if (country !== "other" && digits.length === 10) {
    return `+${country} ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return phone.trim();
}
