import { getAuthBaseUrl } from "../../../utils/apiBaseUrl";
import { ApiError, apiFetch } from "../../../utils/apiClient";
import type { PaidInvitation } from "./paid-welcome-link";

const base = "/api/auth/paid-activation/demo/app";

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
  const setup = await request<WelcomeSetup>("/prepare", invitation, signal);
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
  const result = await request<{ status: "linked" }>("/complete", { setupTicket, ...signup }, signal);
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
