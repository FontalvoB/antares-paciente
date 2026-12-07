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
  locked:
    "Tu cuenta está bloqueada por varios intentos fallidos. Espera unos minutos o restablece tu contraseña.",
  lockedFor:
    "Tu cuenta está bloqueada por varios intentos fallidos. Inténtalo en {minutes} min o restablece tu contraseña.",
  fallback: "Error al iniciar sesión",
} as const;

/** Código estable del Auth para la cuenta bloqueada por intentos fallidos. */
export const ACCOUNT_LOCKED_CODE = "account_locked";

/**
 * Bloqueo por intentos fallidos. Hoy el Auth solo lo indica con el texto del
 * 401 («…bloqueada temporalmente… Podrás entrar en N minutos…» o «…se bloqueó
 * temporalmente…»); la versión nueva envía `{ code: "account_locked" }`. Se
 * aceptan ambos para que el login acierte antes y después de ese despliegue.
 * Devuelve los minutos de espera si se conocen, `null` si no es un bloqueo.
 */
function lockout(error: HttpStatusError): { minutes?: number } | null {
  if (error.status !== 401 && error.status !== 403 && error.status !== 423)
    return null;
  const legacy = /bloquead[ao] temporalmente|se bloque[óo] temporalmente/i.test(
    error.message,
  );
  if (error.code !== ACCOUNT_LOCKED_CODE && !legacy) return null;
  if (error.retryAfterSeconds)
    return { minutes: Math.max(1, Math.ceil(error.retryAfterSeconds / 60)) };
  const stated = /(\d+)\s*minuto/i.exec(error.message);
  return stated ? { minutes: Math.max(1, Number(stated[1])) } : {};
}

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
    const locked = lockout(error);
    if (locked)
      return locked.minutes
        ? i18n.t(LOGIN_ERROR.lockedFor, { minutes: String(locked.minutes) })
        : i18n.t(LOGIN_ERROR.locked);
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
