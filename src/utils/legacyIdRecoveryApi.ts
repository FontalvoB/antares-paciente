import { getApplicationCode, getAuthBaseUrl } from "./apiBaseUrl";
import { clearAccessToken, postJson } from "./authApi";

/**
 * Compatibilidad temporal (AWA-110): recuperación de contraseña por número de
 * identificación + código enviado a un contacto registrado. Solo la importa
 * `LegacyIdRecoveryForm`, que únicamente entra al bundle con
 * `VITE_LEGACY_ID_RECOVERY=true`. Borrar este archivo en el corte definitivo.
 * El código nunca inicia sesión ni crea usuarios.
 */

export interface ContactMethod {
  id: string;
  type: "Email" | "Phone";
  label: string;
}

export interface IdLookupResult {
  patientId: string;
  firstName: string;
  lastName: string;
  documentNumber: string;
  contacts: ContactMethod[];
}

export interface SendCodeResult {
  expiresInSeconds: number;
  devCode?: string | null;
}

/** Consulta los contactos asociados a un número de identificación. */
export function lookupId(documentNumber: string): Promise<IdLookupResult> {
  return postJson<IdLookupResult>(`${getAuthBaseUrl()}/api/auth/id-lookup`, {
    documentNumber,
    application: getApplicationCode(),
  });
}

export function sendRecoveryCode(
  documentNumber: string,
  contactId: string,
  language: "es" | "en" = "es",
): Promise<SendCodeResult> {
  return postJson(`${getAuthBaseUrl()}/api/auth/recovery-code`, {
    documentNumber,
    contactId,
    language,
    application: getApplicationCode(),
  });
}

export async function recoverPassword(
  documentNumber: string,
  contactId: string,
  otp: string,
  newPassword: string,
  language: "es" | "en" = "es",
): Promise<void> {
  await postJson(`${getAuthBaseUrl()}/api/auth/recover-password`, {
    documentNumber,
    contactId,
    otp,
    newPassword,
    language,
    application: getApplicationCode(),
  });
  clearAccessToken();
}
