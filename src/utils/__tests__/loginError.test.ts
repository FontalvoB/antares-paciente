import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import es from "../../i18n/es.json";
import { HttpStatusError } from "../authApi";
import { LOGIN_ERROR, loginErrorMessage } from "../loginError";

const dict = en as Record<string, string>;
const esLang = { lang: "es" as const, t: (s: string) => s };
const enLang = { lang: "en" as const, t: (s: string) => dict[s] ?? s };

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

  it("todos los mensajes existen en ambos catálogos", () => {
    for (const key of Object.values(LOGIN_ERROR)) {
      expect((es as Record<string, string>)[key]).toBe(key);
      expect(dict[key]).toBeTruthy();
    }
  });
});
