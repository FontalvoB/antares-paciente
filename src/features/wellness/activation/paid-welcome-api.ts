import { getAuthBaseUrl } from "../../../utils/apiBaseUrl";
import { ApiError, apiFetch } from "../../../utils/apiClient";
import type { PaidInvitation } from "./paid-welcome-link";

const base = "/api/auth/paid-activation/demo/app";
const activation = "/api/auth/activation";

// La cuenta se crea con nombre y contraseña. Términos, privacidad, contacto de
// emergencia y cuestionario se piden después, dentro de la app y con sesión.
export type WelcomeSetup = {
  email: string;
  setupTicket: string;
  status: "account_setup_required" | "sign_in_required";
};
export type PaidAccountSignup = {
  firstName: string;
  lastName: string;
  password: string;
};

async function request<T>(
  route: string,
  body: object,
  signal?: AbortSignal,
  token?: string,
): Promise<T> {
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
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(12000),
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

export async function preparePaidWelcome(
  invitation: PaidInvitation,
  signal: AbortSignal,
) {
  return validateSetup(
    await request<WelcomeSetup>(base + "/prepare-account", invitation, signal),
  );
}

/**
 * Pide el enlace de activación para una membresía pagada aún sin cuenta. El
 * 202 solo confirma el envío: la cuenta se configura desde el enlace del correo.
 * Los rechazos conservan status y code (ApiError) para mostrar cada motivo.
 */
export async function requestPaidAccountActivation(
  email: string,
  signal?: AbortSignal,
) {
  const result = await request<{ status?: unknown }>(
    base + "/request-activation",
    { email: email.trim() },
    signal,
  );
  if (result.status !== "activation_email_requested")
    throw new Error("Respuesta de activación inválida.");
}

/** El envío devuelve la misma respuesta para cualquier correo. */
export async function sendPaidActivationOtp(
  email: string,
  language: "es" | "en",
  signal: AbortSignal,
) {
  const result = await request<{ expiresIn: number }>(
    activation + "/send-otp",
    { email: email.trim(), language },
    signal,
  );
  if (!Number.isInteger(result.expiresIn) || result.expiresIn <= 0)
    throw new Error("Respuesta de activación inválida.");
  return result;
}

/**
 * El código activation_proof_invalid cubre OTP inválido y falta de pago elegible.
 * Con el ticket verificado se usan completePaidWelcome o redeemPaidWelcome.
 */
export async function verifyPaidActivationOtp(
  email: string,
  otp: string,
  signal: AbortSignal,
) {
  return validateSetup(
    await request<WelcomeSetup>(
      activation + "/verify-otp",
      { email: email.trim(), otp },
      signal,
    ),
  );
}

export const membershipPurchaseUrl = new URL(
  "/membresia",
  "https://agenticwellness.ai",
).href;

function validateSetup(setup: WelcomeSetup) {
  if (
    typeof setup.email !== "string" ||
    !setup.email ||
    typeof setup.setupTicket !== "string" ||
    !setup.setupTicket ||
    (setup.status !== "sign_in_required" &&
      setup.status !== "account_setup_required")
  )
    throw new Error("Respuesta de activación inválida.");
  return {
    status: setup.status,
    email: setup.email,
    setupTicket: setup.setupTicket,
  } satisfies WelcomeSetup;
}

export async function completePaidWelcome(
  setupTicket: string,
  signup: PaidAccountSignup,
  signal: AbortSignal,
) {
  const result = await request<{ status: "linked" }>(
    base + "/complete-account",
    { setupTicket, ...signup },
    signal,
  );
  if (result.status !== "linked")
    throw new Error("Respuesta de activación inválida.");
}

export async function redeemPaidWelcome(
  setupTicket: string,
  accessToken: string,
  signal: AbortSignal,
) {
  const result = await request<{ status: "linked" }>(
    base + "/redeem",
    { setupTicket },
    signal,
    accessToken,
  );
  if (result.status !== "linked")
    throw new Error("Respuesta de activación inválida.");
}

export async function readPaidWelcomeStatus(
  expectedUserId: string,
  signal: AbortSignal,
) {
  try {
    // El estado vive en el prefijo de la app de pago (/demo/app/status), no en el de
    // activación por correo. Apuntarlo mal hacía que un usuario con membresía activa
    // se tratara como no pagado y la app mostrara «confirma tu membresía».
    const status = await apiFetch<{ hasPaidJourney: boolean }>(
      base + "/status",
      { expectedUserId, signal },
    );
    if (typeof status?.hasPaidJourney !== "boolean")
      throw new Error("Estado de activación inválido.");
    return status.hasPaidJourney;
  } catch (error) {
    // Un gateway sin el módulo de activación conserva el inicio de sesión normal.
    if (error instanceof ApiError && error.status === 404) return false;
    throw error;
  }
}
