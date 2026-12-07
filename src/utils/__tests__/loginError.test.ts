import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import es from "../../i18n/es.json";
import { HttpStatusError } from "../authApi";
import { LOGIN_ERROR, loginErrorMessage } from "../loginError";

const dict = en as Record<string, string>;
const fill = (text: string, params?: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => params?.[name] ?? token);
const esLang = { lang: "es" as const, t: (s: string, p?: Record<string, string>) => fill(s, p) };
const enLang = { lang: "en" as const, t: (s: string, p?: Record<string, string>) => fill(dict[s] ?? s, p) };

afterEach(() => vi.unstubAllGlobals());

describe("loginErrorMessage", () => {
  it("conserva el detalle de credenciales del servidor en español", () => {
    const error = new HttpStatusError(
      "Credenciales inválidas. Te quedan 2 intentos antes de que la cuenta se bloquee 15 minutos.",
      401,
    );
    expect(loginErrorMessage(error, esLang)).toBe(error.message);
  });

  it("en inglés traduce credenciales sin filtrar el texto libre del servidor", () => {
    const error = new HttpStatusError(
      "Credenciales inválidas. Te quedan 2 intentos antes de que la cuenta se bloquee 15 minutos.",
      401,
    );
    expect(loginErrorMessage(error, enLang)).toBe(
      dict[LOGIN_ERROR.credentials],
    );
  });

  it("distingue la falta de red de un error de credenciales", () => {
    expect(loginErrorMessage(new TypeError("Failed to fetch"), esLang)).toBe(
      LOGIN_ERROR.network,
    );
    expect(
      loginErrorMessage(new DOMException("timeout", "TimeoutError"), esLang),
    ).toBe(LOGIN_ERROR.network);
  });

  it("distingue la caída del servicio y el bloqueo por intentos", () => {
    expect(
      loginErrorMessage(
        new HttpStatusError("Error al conectarse con el servidor", 503),
        esLang,
      ),
    ).toBe(LOGIN_ERROR.service);
    expect(
      loginErrorMessage(new HttpStatusError("Too many", 429), esLang),
    ).toBe(LOGIN_ERROR.throttled);
  });

  it("sin conexión declarada muestra el mensaje de red aunque el error sea desconocido", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(loginErrorMessage(new Error("x"), esLang)).toBe(LOGIN_ERROR.network);
  });

  describe("cuenta bloqueada (AWA-110)", () => {
    it("con el código estable account_locked muestra el bloqueo, no credenciales", () => {
      const error = new HttpStatusError("Locked", 401, { code: "account_locked" });
      expect(loginErrorMessage(error, enLang)).toBe(dict[LOGIN_ERROR.locked]);
      expect(loginErrorMessage(error, esLang)).toBe(LOGIN_ERROR.locked);
    });

    it("usa la espera que envía el servidor (segundos → minutos)", () => {
      const error = new HttpStatusError("Locked", 401, { code: "account_locked", retryAfterSeconds: 610 });
      expect(loginErrorMessage(error, enLang)).toBe(
        "Your account is locked after too many failed attempts. Try again in 11 min or reset your password.",
      );
      expect(loginErrorMessage(error, esLang)).toBe(
        "Tu cuenta está bloqueada por varios intentos fallidos. Inténtalo en 11 min o restablece tu contraseña.",
      );
    });

    it("reconoce el 401 de bloqueo del Auth actual también en inglés", () => {
      const current = new HttpStatusError(
        "Tu cuenta está bloqueada temporalmente por intentos fallidos. Podrás entrar en 12 minutos o restablece tu contraseña.",
        401,
      );
      expect(loginErrorMessage(current, enLang)).toBe(
        "Your account is locked after too many failed attempts. Try again in 12 min or reset your password.",
      );
      const justLocked = new HttpStatusError(
        "Credenciales inválidas. La cuenta se bloqueó temporalmente por intentos fallidos.",
        401,
      );
      expect(loginErrorMessage(justLocked, enLang)).toBe(dict[LOGIN_ERROR.locked]);
    });

    it("los intentos restantes siguen siendo un error de credenciales", () => {
      const error = new HttpStatusError(
        "Credenciales inválidas. Te quedan 1 intento antes de que la cuenta se bloquee 15 minutos.",
        401,
      );
      expect(loginErrorMessage(error, enLang)).toBe(dict[LOGIN_ERROR.credentials]);
    });
  });

  it("todos los mensajes existen en ambos catálogos", () => {
    for (const key of Object.values(LOGIN_ERROR)) {
      expect((es as Record<string, string>)[key]).toBe(key);
      expect(dict[key]).toBeTruthy();
    }
  });
});
