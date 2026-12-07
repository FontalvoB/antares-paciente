import { apiFetch } from "./apiClient";

/**
 * AWA-110: vinculación de WhatsApp con un código de un solo uso emitido por la
 * app. El backend resuelve al paciente por JWT; ninguna ruta lleva ids.
 * Contrato: GET → { available, linked }; POST /code → { code, expiresAt }.
 * Errores del POST (campo `error` → `ApiError.code`): `whatsapp_unavailable`
 * (404), `already_linked` (409) y `patient_inactive` (409).
 */

const BASE = "/api/v1/people/me/whatsapp-link";

export interface WhatsAppLinkStatus {
  available: boolean;
  linked: boolean;
}

export interface WhatsAppLinkCode {
  /** Formato `AW-XXXX-XXXX`; vence a los 10 minutos y sirve una sola vez. */
  code: string;
  expiresAt: string;
}

export function getWhatsAppLinkStatus(signal?: AbortSignal) {
  return apiFetch<WhatsAppLinkStatus>(BASE, { signal, cache: "no-store" });
}

export function issueWhatsAppLinkCode() {
  return apiFetch<WhatsAppLinkCode>(`${BASE}/code`, { method: "POST" });
}

/**
 * Enlace `wa.me` al número del bot, con el texto prellenado si se indica.
 * Sin `VITE_WHATSAPP_NUMBER` devuelve `null` y la app solo ofrece copiar.
 */
export function whatsAppChatUrl(text?: string, number = import.meta.env.VITE_WHATSAPP_NUMBER): string | null {
  const digits = number?.replace(/\D/g, "") ?? "";
  if (!digits) return null;
  return `https://wa.me/${digits}` + (text ? `?text=${encodeURIComponent(text)}` : "");
}
