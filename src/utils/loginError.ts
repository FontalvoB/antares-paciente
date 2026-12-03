import { HttpStatusError } from "./authApi";
import { localizedError } from "./localizedError";

type Translator = (source: string, params?: Record<string, string>) => string;

interface ErrorLanguage {
  lang: "es" | "en";
  t: Translator;
}

/** Claves de catálogo (es.json/en.json) de los mensajes de inicio de sesión. */
export const LOGIN_ERROR = {
  credentials: "El correo o la contraseña no son correctos.",
  network:
    "No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.",
  service:
    "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  throttled: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  fallback: "Error al iniciar sesión",
} as const;

/**
 * Fallo de transporte: sin conexión, DNS, CORS o timeout del fetch. El servidor
 * nunca respondió, así que no es un problema de credenciales.
 */
function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true; // fetch rechaza con TypeError sin red
  if (error instanceof DOMException)
    return (
      error.name === "TimeoutError" ||
      error.name === "AbortError" ||
      error.name === "NetworkError"
    );
  return false;
}

/**
 * Mensaje del login por correo que distingue credenciales, red y servicio.
 * 401/403 conservan el detalle del servidor cuando el catálogo lo conoce
 * (p. ej. intentos restantes en español) y si no caen a un texto claro.
 */
export function loginErrorMessage(error: unknown, i18n: ErrorLanguage): string {
  if (error instanceof HttpStatusError) {
    if (error.status === 401 || error.status === 403)
      return localizedError(error, i18n, LOGIN_ERROR.credentials);
    if (error.status === 429) return i18n.t(LOGIN_ERROR.throttled);
    if (error.status >= 500) return i18n.t(LOGIN_ERROR.service);
    return localizedError(error, i18n, LOGIN_ERROR.fallback);
  }
  if (
    isNetworkFailure(error) ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  ) {
    return i18n.t(LOGIN_ERROR.network);
  }
  return localizedError(error, i18n, LOGIN_ERROR.fallback);
}
