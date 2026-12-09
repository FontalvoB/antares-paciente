import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PasswordResetPage } from "../PasswordResetPage";
import { HttpStatusError } from "../../utils/authApi";
import type { PasswordResetArrival } from "../../features/auth/password-reset-link";
import en from "../../i18n/en.json";

const mocks = vi.hoisted(() => ({
  lang: "es" as "es" | "en",
  setLang: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock("../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: mocks.lang,
    setLang: mocks.setLang,
    t: (key: string, params?: Record<string, string>) => {
      let text = mocks.lang === "en" ? (en as Record<string, string>)[key] ?? `MISSING:${key}` : key;
      for (const [name, value] of Object.entries(params ?? {})) text = text.replace(`{${name}}`, value);
      return text;
    },
  }),
}));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("../../components/BrandWordmark", () => ({ BrandWordmark: () => null }));
vi.mock("../../components/EmailRecoveryForm", () => ({
  EmailRecoveryForm: ({ onBack }: { onBack: () => void }) => (
    <div>
      <h1>Recupera tu contraseña</h1>
      <button onClick={onBack}>Volver al inicio de sesión</button>
    </div>
  ),
}));
vi.mock("../../utils/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/authApi")>()),
  confirmPasswordReset: mocks.confirm,
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonIcon: () => null,
  IonSpinner: () => null,
  IonButton: ({ children, onClick, disabled, type, "aria-label": label }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type={type ?? "button"} onClick={onClick} disabled={disabled} aria-label={label}>{children}</button>
  ),
  IonInput: ({ id, value, type, readonly, onIonInput, "aria-labelledby": labelledBy }: {
    id: string; value: string; type: string; readonly?: boolean; "aria-labelledby"?: string;
    onIonInput?: (event: { detail: { value: string } }) => void; children?: ReactNode;
  }) => (
    <input id={id} type={type} value={value} readOnly={readonly} aria-labelledby={labelledBy}
      onChange={(event) => onIonInput?.({ detail: { value: event.target.value } })} />
  ),
}));

const credentials = { userId: "6f1c2d3e-0000-4000-8000-000000000001", token: "secret-token-value-123456" };
const arrival = (overrides: Partial<PasswordResetArrival> = {}): PasswordResetArrival =>
  ({ id: 1, credentials, language: null, ...overrides });
const handlers = () => ({ onClose: vi.fn(), onSignOut: vi.fn(), onCredentialsSpent: vi.fn() });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillValid = () => {
  type("Nueva contraseña", "Nueva#Clave1");
  type("Confirmar contraseña", "Nueva#Clave1");
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));

describe("PasswordResetPage", () => {
  beforeEach(() => {
    mocks.lang = "es";
    mocks.setLang.mockReset();
    mocks.confirm.mockReset();
  });

  it("envía la contraseña con las credenciales del enlace y ofrece iniciar sesión sin abrirla", async () => {
    mocks.confirm.mockResolvedValue(undefined);
    const props = handlers();
    render(<PasswordResetPage arrival={arrival()} signedIn={false} {...props} />);

    expect(screen.getByRole("heading", { level: 1, name: "Crea una contraseña nueva" })).toBeTruthy();
    expect(document.body.textContent).not.toContain(credentials.token);
    expect(document.body.textContent).not.toContain(credentials.userId);
    fillValid();
    save();

    await screen.findByRole("heading", { name: "Tu contraseña está lista" });
    expect(mocks.confirm).toHaveBeenCalledWith({ ...credentials, newPassword: "Nueva#Clave1" }, expect.any(AbortSignal));
    expect(props.onCredentialsSpent).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ir a iniciar sesión" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSignOut).not.toHaveBeenCalled();
  });

  it("con sesión abierta no la cierra sola: cerrar sesión es una decisión explícita", async () => {
    mocks.confirm.mockResolvedValue(undefined);
    const props = handlers();
    render(<PasswordResetPage arrival={arrival()} signedIn {...props} />);
    fillValid();
    save();

    await screen.findByRole("heading", { name: "Tu contraseña está lista" });
    expect(props.onSignOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Seguir en la app" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión e ingresar de nuevo" }));
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });

  it("valida requisitos y coincidencia antes de llamar al servidor", () => {
    render(<PasswordResetPage arrival={arrival()} signedIn={false} {...handlers()} />);
    type("Nueva contraseña", "corta");
    type("Confirmar contraseña", "corta");
    save();
    expect(screen.getByRole("alert").textContent).toBe("La contraseña no cumple los requisitos.");

    type("Nueva contraseña", "Nueva#Clave1");
    type("Confirmar contraseña", "Nueva#Clave2");
    save();
    expect(screen.getByRole("alert").textContent).toBe("Las contraseñas no coinciden.");
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("un enlace incompleto no muestra el formulario y permite pedir otro", () => {
    const props = handlers();
    render(<PasswordResetPage arrival={arrival({ credentials: null })} signedIn={false} {...props} />);
    expect(screen.getByRole("heading", { name: "Este enlace ya no es válido" })).toBeTruthy();
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pedir un enlace nuevo" }));
    expect(screen.getByRole("heading", { name: "Recupera tu contraseña" })).toBeTruthy();
  });

  it.each([
    [new HttpStatusError("raw server text", 400, { code: "invalid_reset_link" }), "invalid"],
    [new HttpStatusError("raw server text", 400, { code: "password_policy" }), "La contraseña no cumple los requisitos."],
    [new HttpStatusError("raw server text", 429), "Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo."],
    [new HttpStatusError("raw server text", 503, { code: "password_reset_unavailable" }), "El cambio de contraseña no está disponible en este momento. Inténtalo más tarde."],
    [new TypeError("Failed to fetch"), "No pudimos cambiar tu contraseña. Revisa tu conexión e inténtalo de nuevo."],
  ])("traduce %o a un mensaje seguro", async (failure, expected) => {
    mocks.confirm.mockRejectedValue(failure);
    const props = handlers();
    render(<PasswordResetPage arrival={arrival()} signedIn={false} {...props} />);
    fillValid();
    save();

    if (expected === "invalid") {
      await screen.findByRole("heading", { name: "Este enlace ya no es válido" });
      expect(props.onCredentialsSpent).toHaveBeenCalledTimes(1);
    } else {
      expect((await screen.findByRole("alert")).textContent).toBe(expected);
      expect(props.onCredentialsSpent).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Guardar contraseña" })).toBeTruthy();
    }
    expect(document.body.textContent).not.toContain("raw server text");
  });

  it("al desmontarse (cancelar o enlace nuevo) aborta el envío y descarta su respuesta", async () => {
    let signal: AbortSignal | undefined;
    let resolve: () => void = () => {};
    mocks.confirm.mockImplementation((_input, abort: AbortSignal) => {
      signal = abort;
      return new Promise<void>((done) => { resolve = done; });
    });
    const props = handlers();
    const view = render(<PasswordResetPage arrival={arrival()} signedIn={false} {...props} />);
    fillValid();
    save();
    await waitFor(() => expect(signal).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => resolve());
    expect(props.onCredentialsSpent).not.toHaveBeenCalled();
  });

  it("aplica el idioma del enlace y tiene todo el texto en inglés", () => {
    mocks.lang = "en";
    render(<PasswordResetPage arrival={arrival({ language: "en" })} signedIn={false} {...handlers()} />);
    expect(mocks.setLang).toHaveBeenCalledWith("en");
    expect(document.body.textContent).not.toContain("MISSING:");
    expect(screen.getByRole("heading", { name: "Create a new password" })).toBeTruthy();
  });
});
