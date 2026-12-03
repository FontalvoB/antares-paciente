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

export type ManualActivationCheck = {
  status: "eligible";
  /** false: compra histórica sin código; se activa desde el enlace de bienvenida. */
  codeAvailable: boolean;
};

export type ManualActivation = PaidAccountSignup & {
  email: string;
  code: string;
};

/** Código de compra de un solo uso: 8 caracteres en formato XXXX-XXXX. */
export const ACTIVATION_CODE_PATTERN = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** Normaliza lo escrito o pegado a XXXX-XXXX en mayúsculas (sin distinguir mayúsculas). */
export function formatActivationCode(raw: string) {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return chars.length > 4 ? chars.slice(0, 4) + "-" + chars.slice(4) : chars;
}

/**
 * Comprueba si el correo tiene una membresía pagada activa sin cuenta. No envía
 * correos. Los rechazos conservan status y code (ApiError) para cada motivo.
 */
export async function checkPaidAccountActivation(
  email: string,
  signal?: AbortSignal,
): Promise<ManualActivationCheck> {
  const result = await request<{ status?: unknown; codeAvailable?: unknown }>(
    base + "/check-activation",
    { email: email.trim() },
    signal,
  );
  if (result.status !== "eligible" || typeof result.codeAvailable !== "boolean")
    throw new Error("Respuesta de activación inválida.");
  return { status: "eligible", codeAvailable: result.codeAvailable };
}

/** Crea la cuenta con el código de compra. El inicio de sesión va aparte. */
export async function completeManualActivation(
  activation: ManualActivation,
  signal?: AbortSignal,
) {
  const result = await request<{ status?: unknown }>(
    base + "/complete-manual",
    {
      email: activation.email.trim(),
      code: formatActivationCode(activation.code),
      firstName: activation.firstName.trim(),
      lastName: activation.lastName.trim(),
      password: activation.password,
    },
    signal,
  );
  if (result.status !== "linked")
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
