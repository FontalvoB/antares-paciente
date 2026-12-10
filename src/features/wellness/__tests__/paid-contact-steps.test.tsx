import { describe, expect, it } from "vitest";
import { emergencyContactSteps } from "../components/objective/contactSteps";
import type { PatientEmergencyContact } from "../../../utils/patientProfileApi";

const contact = (patch: Partial<PatientEmergencyContact> = {}): PatientEmergencyContact => ({
  name: "", relationship: "", phone: "", email: "", ...patch,
});
const steps = (primary: PatientEmergencyContact, secondary = contact()) =>
  emergencyContactSteps({ primary, secondary, onPrimaryChange: () => {}, onSecondaryChange: () => {}, prefix: "c" })
    .map(({ key, error, focus }) => [key, error, focus]);

describe("emergencyContactSteps · contactos en una pantalla (AWA-110)", () => {
  it("valida la sección completa y enfoca el campo del contacto principal que falla", () => {
    expect(steps(contact())).toEqual([["main", "El contacto principal requiere nombre y teléfono.", "c-name"]]);
    expect(steps(contact({ name: "Luis" })))
      .toEqual([["main", "El contacto principal requiere nombre y teléfono.", "c-cel"]]);
    expect(steps(contact({ name: "Luis", phone: "+5712" })))
      .toEqual([["main", "Ingresa un teléfono válido con el código de país seleccionado.", "c-cel"]]);
    expect(steps(contact({ name: "Luis", phone: "+573001234567", email: "luis@" })))
      .toEqual([["main", "Revisa el correo de tus contactos de emergencia.", "c-mail"]]);
    expect(steps(contact({ name: "Luis", phone: "+573001234567" }))).toEqual([["main", null, undefined]]);
  });

  it("el contacto opcional vacío no bloquea; empezado, enfoca su campo pendiente", () => {
    const primary = contact({ name: "Luis", phone: "+573001234567" });
    expect(steps(primary, contact({ name: "Eva" })))
      .toEqual([["main", "Completa el nombre y el teléfono del segundo contacto o déjalo vacío.", "c2-cel"]]);
    expect(steps(primary, contact({ phone: "+573001234568" })))
      .toEqual([["main", "Completa el nombre y el teléfono del segundo contacto o déjalo vacío.", "c2-name"]]);
    expect(steps(primary, contact({ name: "Eva", phone: "+573001234568" }))).toEqual([["main", null, undefined]]);
  });
});
