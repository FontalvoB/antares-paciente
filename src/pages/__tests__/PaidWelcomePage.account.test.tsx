import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PaidWelcomePage } from "../PaidWelcomePage";
import { ApiError } from "../../utils/apiClient";

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  complete: vi.fn(),
  redeem: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../context/AppContext", () => ({ useApp: () => ({ user: {}, logout: vi.fn() }) }));
vi.mock("../../i18n/I18nContext", () => ({
  useI18n: () => ({
    setLang: vi.fn(),
    t: (key: string, vars?: Record<string, string>) =>
      key.replace(/\{(\w+)\}/g, (_, name: string) => vars?.[name] ?? name),
  }),
}));
vi.mock("../../features/wellness/components/PaidJourneyMasthead", () => ({ PaidJourneyMasthead: () => null }));
vi.mock("../../features/wellness/components/onboarding", () => ({
  WellnessStepper: ({ current, total }: { current: number; total: number }) => <p>{`Paso ${current} de ${total}`}</p>,
  PasswordStep: ({ password, onPasswordChange, onSubmit, onBack, busy, error }: {
    password: string; onPasswordChange: (value: string) => void; onSubmit: () => void;
    onBack: () => void; busy: boolean; error: string | null;
  }) => (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <label>Nueva contraseña<input value={password} onChange={(event) => onPasswordChange(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>Crear cuenta</button>
      <button type="button" onClick={onBack}>Volver</button>
    </form>
  ),
}));
vi.mock("../../features/wellness/activation/paid-welcome-api", () => ({
  preparePaidWelcome: mocks.prepare,
  completePaidWelcome: mocks.complete,
  redeemPaidWelcome: mocks.redeem,
}));
vi.mock("../../utils/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/authApi")>()),
  getAccessToken: () => null,
  authenticateEmail: mocks.authenticate,
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonIcon: () => null,
  IonSpinner: () => null,
  IonButton: ({ children, onClick, disabled, type = "button" }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type={type} onClick={onClick} disabled={disabled}>{children}</button>
  ),
  IonInput: ({ label, value, readonly, type, onIonInput }: {
    label: string; value: string; readonly?: boolean; type?: string;
    onIonInput?: (event: { detail: { value: string } }) => void;
  }) => (
    <label>{label}<input type={type} value={value} readOnly={readonly}
      onChange={(event) => onIonInput?.({ detail: { value: event.target.value } })} /></label>
  ),
}));

const email = "member@example.invalid";
const link = { id: 1, language: "es" as const, invitation: { paymentId: "p", token: "t".repeat(16) } };
const props = () => ({ setSubmitting: vi.fn(), onClose: vi.fn(), onLinked: vi.fn() });
const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

describe("PaidWelcomePage · cuenta antes de los documentos", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
  });

  it("crea la cuenta solo con nombre y contraseña, sin contacto de emergencia ni documentos", async () => {
    mocks.prepare.mockResolvedValue({ status: "account_setup_required", email, setupTicket: "ticket" });
    mocks.complete.mockResolvedValue(undefined);
    mocks.authenticate.mockResolvedValue({ accessToken: "jwt" });
    const handlers = props();
    render(<PaidWelcomePage link={link} {...handlers} />);

    expect(await screen.findByRole("heading", { level: 1, name: "Tu nombre" })).toBeTruthy();
    expect(screen.getByText("Paso 1 de 2")).toBeTruthy();
    expect((screen.getByLabelText("Correo de tu membresía") as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByLabelText(/emergencia/i)).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("alert").textContent).toBe("Completa tu nombre y tu apellido.");
    type("Nombre", " Ana ");
    type("Apellido", "Prueba");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Crea tu contraseña" })).toBeTruthy();
    expect(screen.getByText("Paso 2 de 2")).toBeTruthy();
    type("Nueva contraseña", "Welcome123!");
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));

    await waitFor(() => expect(handlers.onLinked).toHaveBeenCalledWith(email, "jwt", "Ana Prueba"));
    expect(mocks.complete).toHaveBeenCalledWith("ticket",
      { firstName: "Ana", lastName: "Prueba", password: "Welcome123!" }, expect.any(AbortSignal));
    expect(mocks.authenticate).toHaveBeenCalledWith(email, "Welcome123!", false, expect.any(AbortSignal));
    expect(mocks.redeem).not.toHaveBeenCalled();
  });

  it("si la cuenta aparece mientras tanto, vuelve a preparar y pide iniciar sesión", async () => {
    mocks.prepare.mockResolvedValueOnce({ status: "account_setup_required", email, setupTicket: "ticket" })
      .mockResolvedValueOnce({ status: "sign_in_required", email, setupTicket: "ticket-2" });
    mocks.complete.mockRejectedValue(new ApiError({ message: "x", status: 409, code: "sign_in_required" }));
    render(<PaidWelcomePage link={link} {...props()} />);

    await screen.findByRole("heading", { level: 1, name: "Tu nombre" });
    type("Nombre", "Ana");
    type("Apellido", "Prueba");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    type("Nueva contraseña", "Welcome123!");
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Ya tienes una cuenta" })).toBeTruthy();
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    expect((screen.getByLabelText("Contraseña") as HTMLInputElement).value).toBe("");
  });

  it("conserva el reintento ante un fallo de red al preparar", async () => {
    mocks.prepare.mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "account_setup_required", email, setupTicket: "ticket" });
    render(<PaidWelcomePage link={link} {...props()} />);

    expect((await screen.findByRole("alert")).textContent)
      .toBe("No pudimos continuar. Revisa tu conexión e intenta de nuevo.");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Tu nombre" })).toBeTruthy();
  });
});
