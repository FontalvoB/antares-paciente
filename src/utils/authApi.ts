import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { getAuthBaseUrl, getApplicationCode } from "./apiBaseUrl";

const ACCESS_TOKEN_KEY = "copp_access_token";

export interface LoginResult {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

/**
 * Error HTTP del Auth service con status numérico. Permite distinguir una
 * sesión muerta (401) de un fallo de red al decidir si se cierra la sesión.
 */
export class HttpStatusError extends Error {
  readonly status: number;
  /** Código estable del Auth cuando lo envía (p. ej. `account_locked`). */
  readonly code?: string;
  /** Espera indicada por el servidor (cuerpo o cabecera Retry-After), en segundos. */
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    detail: { code?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "HttpStatusError";
    this.status = status;
    this.code = detail.code;
    this.retryAfterSeconds = detail.retryAfterSeconds;
  }
}

/** Segundos de espera válidos (> 0) desde un número o texto numérico. */
function positiveSeconds(value: unknown): number | undefined {
  const seconds =
    typeof value === "number" ? value
    : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value)
    : NaN;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/**
 * Cliente del Auth service (COPP-ADRESD). En desarrollo se consume a través
 * del proxy de Vite (mismo origen → la cookie HttpOnly de refresh funciona
 * sin CORS). El application es el código de la app móvil: "app".
 */
async function post(path: string, body?: unknown, signal?: AbortSignal, recovery = false): Promise<Response> {
  // Timeout defensivo (10 s): en WebView nativo una IP inalcanzable puede
  // dejar el fetch colgado para siempre y con él el splash de arranque.
  const res = await fetch(path, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    credentials: recovery ? "omit" : "include",
    ...(recovery && { cache: "no-store", redirect: "error", referrerPolicy: "no-referrer" }),
    body: body ? JSON.stringify(body) : undefined,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    let message = "Error al conectarse con el servidor";
    let code: string | undefined;
    let retryAfterSeconds = positiveSeconds(res.headers?.get?.("Retry-After"));
    try {
      const data = await res.json();
      if (!recovery && data && typeof data.message === "string") message = data.message;
      else if (!recovery && data && typeof data.detail === "string") message = data.detail;
      if (data && typeof data.code === "string") code = data.code;
      retryAfterSeconds =
        positiveSeconds(data?.retryAfterSeconds) ??
        positiveSeconds(data?.retryAfter) ??
        retryAfterSeconds;
    } catch {
      /* el cuerpo no es JSON */
    }
    throw new HttpStatusError(message, res.status, { code, retryAfterSeconds });
  }

  return res;
}

export async function postJson<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  return (await post(path, body, signal)).json() as Promise<T>;
}

export async function requestPasswordReset(
  email: string,
  language: "es" | "en",
): Promise<void> {
  await post(`${getAuthBaseUrl()}/api/auth/account/password-reset/request`, {
    email: email.trim(),
    language,
  });
}

/** Confirms the one-time credential, independently of any signed-in user or cookie. */
export async function confirmPasswordReset(
  input: { userId: string; token: string; newPassword: string },
  signal?: AbortSignal,
): Promise<void> {
  const endpoint = `${getAuthBaseUrl()}/api/auth/account/password-reset/confirm`;
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios") {
    // The WebView fetch shim does not forward redirect or cancellation options.
    // Use the native HTTP option explicitly so a 307/308 cannot forward the token.
    const url = new URL(endpoint);
    if ((!import.meta.env.DEV && url.protocol !== "https:") || url.username || url.password) {
      throw new Error("Invalid recovery gateway");
    }
    signal?.throwIfAborted();
    const response = await CapacitorHttp.post({
      url: url.href,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      data: input,
      disableRedirects: true,
      connectTimeout: 10000,
      readTimeout: 10000,
    });
    signal?.throwIfAborted();
    if (response.status !== 204) {
      const code = typeof response.data?.code === "string" ? response.data.code : undefined;
      throw new HttpStatusError("Recovery request failed", response.status, { code });
    }
    return;
  }
  const response = await post(endpoint, input, signal, true);
  if (response.status !== 204) throw new HttpStatusError("Unexpected recovery response", response.status);
}

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  permissions: string[];
}

export function persistAccessToken(token: string): void {
  sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
  localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(ACCESS_TOKEN_KEY);
}

/** Login de una cuenta existente con correo y contraseña. */
export async function loginUser(
  email: string,
  password: string,
  rememberMe: boolean,
): Promise<LoginResult> {
  const result = await authenticateEmail(email, password, rememberMe);
  persistAccessToken(result.accessToken);
  return result;
}

/** Permite completar una vinculación antes de establecer la sesión en la app. */
export function authenticateEmail(
  email: string,
  password: string,
  rememberMe: boolean,
  signal?: AbortSignal,
): Promise<LoginResult> {
  return postJson<LoginResult>(
    `${getAuthBaseUrl()}/api/auth/login`,
    {
      email: email.trim(),
      password,
      application: getApplicationCode(),
      rememberMe,
    },
    signal,
  );
}

/**
 * Intenta restaurar la sesión del usuario al cargar la app mediante el refresh
 * token (cookie HttpOnly copp_refresh_token).
 *
 * - 401 en el refresh = cookie ausente/inválida → la sesión ya NO es
 *   recuperable: se limpia el token y se notifica (vuelta al login).
 * - Fallo de red / backend caído con token local previo → se conserva la
 *   sesión (modo offline), el watcher de expiración la revalidará después.
 */
/** Promesa de restauración en vuelo: coalesce a todos los llamadores
 *  concurrentes del boot (AppContext.checkSession + cliente GraphQL vía
 *  ensureFreshAccessToken). Sin esto, dos refresh simultáneos con la misma
 *  cookie rotan y compiten: el perdedor activa la detección de reuso del
 *  backend (401 "invalid") y la sesión se mata a sí misma. */
let restoreInFlight: Promise<LoginResult | null> | null = null;

export async function restoreSession(): Promise<LoginResult | null> {
  if (restoreInFlight) return restoreInFlight;
  restoreInFlight = restoreSessionOnce().finally(() => {
    restoreInFlight = null;
  });
  return restoreInFlight;
}

async function restoreSessionOnce(): Promise<LoginResult | null> {
  // Token local previo: si el refresh falla por red caída, la sesión se
  // conserva (modo offline) con este token hasta que el watcher la revalide.
  const existingToken = getAccessToken();
  const expiry = getTokenExpiry(existingToken);
  if (existingToken && expiry !== null && expiry > Date.now() + 30_000) {
    return { accessToken: existingToken, tokenType: "Bearer", expiresIn: Math.floor((expiry - Date.now()) / 1000) };
  }
  const { status, result } = await sharedRefresh();
  if (status === 401) {
    clearSessionAndNotify();
    return null;
  }
  if (status === 409) return null; // A newer login/logout superseded this refresh.
  if (result) return result;
  // Fallo de red (status 0): la sesión se conserva con el token local previo.
  if (existingToken) {
    return {
      accessToken: existingToken,
      tokenType: "Bearer",
      expiresIn: 3600,
    };
  }
  clearAccessToken();
  return null;
}

/**
 * Obtiene la información del usuario autenticado actualmente si existe token activo.
 */
export async function getMe(): Promise<CurrentUser | null> {
  const token = getAccessToken();
  if (!token) return null;
  try {
    const res = await fetch(`${getAuthBaseUrl()}/api/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as CurrentUser;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  clearAccessToken();
  try {
    await postJson<{ message: string }>(`${getAuthBaseUrl()}/api/auth/logout`, {
      application: getApplicationCode(),
    });
  } catch {
    /* el logout es idempotente: sin cookie también responde 200 */
  }
}

export function getAccessToken(): string | null {
  return (
    sessionStorage.getItem(ACCESS_TOKEN_KEY) ??
    localStorage.getItem(ACCESS_TOKEN_KEY)
  );
}

/**
 * `exp` del JWT en milisegundos (epoch). `null` si el token no es un JWT
 * decodificable (p. ej. el token demo de acceso local).
 */
export function getTokenExpiry(
  token: string | null = getAccessToken(),
): number | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * ¿El access token actual ya venció? Margen por defecto de 30 s para evitar
 * usarlo justo cuando expira. Token demo o ilegible → `false` (no participa).
 */
export function isAccessTokenExpired(skewMs = 30_000): boolean {
  const expiry = getTokenExpiry();
  return expiry !== null && Date.now() >= expiry - skewMs;
}

type SessionInvalidListener = () => void;
const sessionInvalidListeners = new Set<SessionInvalidListener>();

export function onSessionInvalid(listener: SessionInvalidListener): () => void {
  sessionInvalidListeners.add(listener);
  return () => sessionInvalidListeners.delete(listener);
}

export function clearSessionAndNotify(): void {
  clearAccessToken();
  sessionInvalidListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore subscriber error */
    }
  });
}

export async function ensureFreshAccessToken(): Promise<string | null> {
  const token = getAccessToken();
  if (token && !isAccessTokenExpired()) return token;
  const restored = await restoreSession();
  return restored?.accessToken ?? null;
}

// --- Single-flight de refresh COMPARTIDO por toda la app ---

/**
 * Resultado del refresh compartido: `status` HTTP del backend (0 = fallo de
 * red sin respuesta) y el `LoginResult` si el refresh fue exitoso.
 */
export interface SharedRefreshResult {
  status: number;
  result: LoginResult | null;
}

/**
 * ÚNICO punto de refresh para toda la app (login por cookie HttpOnly).
 *
 * El backend rota el refresh token con reclamación atómica: dos POST
 * concurrentes con la misma cookie compiten y el perdedor recibe 401
 * ("already claimed"), lo que mata la sesión aunque la ganadora la dejó
 * válida. Histórico en producción (TestFlight): sesiones cerradas justo
 * después del login por refreshes simultáneos de caminos independientes.
 * Por eso TODO caller (apiClient.doRefresh, scores-service.attemptRefresh,
 * restoreSession) DEBE pasar por esta promesa única: mientras hay un refresh
 * en vuelo, los demás se coalescen a la misma respuesta.
 */
let sharedRefreshPromise: Promise<SharedRefreshResult> | null = null;

export function sharedRefresh(): Promise<SharedRefreshResult> {
  if (!sharedRefreshPromise) {
    sharedRefreshPromise = (typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(`copp-refresh-${getApplicationCode()}`, performSharedRefresh)
      : performSharedRefresh()).finally(() => {
      sharedRefreshPromise = null;
    });
  }
  return sharedRefreshPromise;
}

async function performSharedRefresh(): Promise<SharedRefreshResult> {
  const originalToken = getAccessToken();
  try {
    // Timeout defensivo (10 s), igual que postJson: en WebView nativo una
    // IP inalcanzable puede dejar el fetch colgado para siempre.
    // `application` selecciona la cookie propia de la app (copp_refresh_token_app)
    // y evita restaurar la sesión de otra aplicación que comparta el host
    // (p. ej. el ERP en localhost durante el desarrollo).
    const res = await fetch(`${getAuthBaseUrl()}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ application: getApplicationCode() }),
      signal: AbortSignal.timeout(10000),
    });
    if (getAccessToken() !== originalToken) return { status: 409, result: null };
    if (!res.ok) return { status: res.status, result: null };
    const result = (await res.json()) as LoginResult;
    if (getAccessToken() !== originalToken) return { status: 409, result: null };
    // Rotación: persistir el access token nuevo para los callers que solo
    // esperaban `true` (antes solo restoreSession lo persistía).
    persistAccessToken(result.accessToken);
    return { status: res.status, result };
  } catch {
    if (getAccessToken() !== originalToken) return { status: 409, result: null };
    return { status: 0, result: null };
  }
}
