import { getAuthBaseUrl } from "../../../utils/apiBaseUrl";
import { ApiError, apiFetch } from "../../../utils/apiClient";
import type { PaidInvitation } from "./paid-welcome-link";

const base = "/api/auth/paid-activation/demo/app";
const activation = "/api/auth/activation";

export type PaidWelcomeDocument = { code: string; title: string; content: string; versionId: string };
type WelcomeBase = { email: string; setupTicket: string };
export type WelcomeSetup = WelcomeBase & (
  | { status: "setup_required"; documents: [PaidWelcomeDocument, PaidWelcomeDocument] }
  | { status: "sign_in_required" }
);
export type PaidSignup = {
  firstName: string;
  lastName: string;
  emergencyName: string;
  emergencyPhone: string;
  password: string;
  versionIds: string[];
};

async function request<T>(route: string, body: object, signal?: AbortSignal, token?: string): Promise<T> {
  const response = await fetch(getAuthBaseUrl() + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new ApiError({
      status: response.status,
      code: typeof result?.code === "string" ? result.code : undefined,
      message: "No se pudo continuar la activación.",
    });
  }
  return result as T;
}

export async function preparePaidWelcome(invitation: PaidInvitation, signal: AbortSignal) {
  return validateSetup(await request<WelcomeSetup>(base + "/prepare", invitation, signal));
}

/** El 202 se muestra igual para cualquier correo. El OTP se comprueba antes de cargar el formulario. */
export async function sendPaidActivationOtp(email: string, language: "es" | "en", signal: AbortSignal) {
  const result = await request<{ expiresIn: number }>(activation + "/send-otp", { email: email.trim(), language }, signal);
  if (!Number.isInteger(result.expiresIn) || result.expiresIn <= 0) throw new Error("Respuesta de activación inválida.");
  return result;
}

/** activation_proof_invalid cubre código inválido, correo inexistente y ausencia de pago elegible. */
export async function verifyPaidActivationOtp(email: string, otp: string, signal: AbortSignal) {
  return validateSetup(await request<WelcomeSetup>(activation + "/verify-otp", { email: email.trim(), otp }, signal));
}

/** Reutiliza el formulario, los documentos versionados y el ticket de la activación normal. */
export async function completePaidEmailActivation(setupTicket: string, signup: PaidSignup, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>(activation + "/complete", { setupTicket, ...signup }, signal);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

export async function redeemPaidEmailActivation(setupTicket: string, accessToken: string, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>(activation + "/redeem", { setupTicket }, signal, accessToken);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

/** Destino del CTA de compra junto al mensaje genérico de activación. */
export const membershipPurchaseUrl = new URL("/membresia", "https://agenticwellness.ai").href;

function validateSetup(setup: WelcomeSetup) {
  if (typeof setup.email !== "string" || !setup.email
    || typeof setup.setupTicket !== "string" || !setup.setupTicket
    || setup.status !== "sign_in_required" && setup.status !== "setup_required")
    throw new Error("Respuesta de activación inválida.");
  if (setup.status === "setup_required" && (
    !Array.isArray(setup.documents) || setup.documents.length !== 2
    || setup.documents.some((doc) => !doc || typeof doc.title !== "string" || !doc.title
      || typeof doc.content !== "string" || !doc.content || typeof doc.versionId !== "string" || !doc.versionId)
    || setup.documents[0].versionId === setup.documents[1].versionId
  )) throw new ApiError({ status: 503, code: "consent_unavailable", message: "Documentos no disponibles." });
  return setup;
}

export async function completePaidWelcome(setupTicket: string, signup: PaidSignup, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>(base + "/complete", { setupTicket, ...signup }, signal);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

export async function redeemPaidWelcome(setupTicket: string, accessToken: string, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>(base + "/redeem", { setupTicket }, signal, accessToken);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

export async function readPaidWelcomeStatus(expectedUserId: string, signal: AbortSignal) {
  try {
    const status = await apiFetch<{ hasPaidJourney: boolean }>(activation + "/status", { expectedUserId, signal });
    if (typeof status?.hasPaidJourney !== "boolean") throw new Error("Estado de activación inválido.");
    return status.hasPaidJourney;
  } catch (error) {
    // Un gateway sin el módulo de activación conserva el inicio de sesión normal.
    if (error instanceof ApiError && error.status === 404) return false;
    throw error;
  }
}
