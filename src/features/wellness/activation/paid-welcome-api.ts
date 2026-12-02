import { getAuthBaseUrl } from "../../../utils/apiBaseUrl";
import { ApiError, apiFetch } from "../../../utils/apiClient";
import type { PaidInvitation } from "./paid-welcome-link";

const base = "/api/auth/paid-activation/demo/app";

// La cuenta se crea con nombre y contraseña. Términos, privacidad, contacto de
// emergencia y cuestionario se piden después, dentro de la app y con sesión.
export type WelcomeSetup = {
  email: string;
  setupTicket: string;
  status: "account_setup_required" | "sign_in_required";
};
export type PaidAccountSignup = { firstName: string; lastName: string; password: string };

async function request<T>(route: string, body: object, signal?: AbortSignal, token?: string): Promise<T> {
  const response = await fetch(getAuthBaseUrl() + base + route, {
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
  const setup = await request<WelcomeSetup>("/prepare-account", invitation, signal);
  if (typeof setup.email !== "string" || !setup.email
    || typeof setup.setupTicket !== "string" || !setup.setupTicket
    || setup.status !== "sign_in_required" && setup.status !== "account_setup_required")
    throw new Error("Respuesta de activación inválida.");
  return { status: setup.status, email: setup.email, setupTicket: setup.setupTicket } satisfies WelcomeSetup;
}

export async function completePaidWelcome(setupTicket: string, signup: PaidAccountSignup, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>("/complete-account", { setupTicket, ...signup }, signal);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

export async function redeemPaidWelcome(setupTicket: string, accessToken: string, signal: AbortSignal) {
  const result = await request<{ status: "linked" }>("/redeem", { setupTicket }, signal, accessToken);
  if (result.status !== "linked") throw new Error("Respuesta de activación inválida.");
}

export async function readPaidWelcomeStatus(expectedUserId: string, signal: AbortSignal) {
  try {
    const status = await apiFetch<{ hasPaidJourney: boolean }>(base + "/status", { expectedUserId, signal });
    if (typeof status?.hasPaidJourney !== "boolean") throw new Error("Estado de activación inválido.");
    return status.hasPaidJourney;
  } catch (error) {
    // Un gateway sin el módulo de activación conserva el inicio de sesión normal.
    if (error instanceof ApiError && error.status === 404) return false;
    throw error;
  }
}
