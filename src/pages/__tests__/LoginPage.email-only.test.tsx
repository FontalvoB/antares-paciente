import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { LoginPage } from "../LoginPage";

// AWA-110: build por defecto (sin VITE_LEGACY_ID_RECOVERY). El correo es el
// único identificador para entrar y para recuperar la contraseña.
const api = vi.hoisted(() => {
  class HttpStatusError extends Error {
    readonly status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
  }
  return { HttpStatusError, loginUser: vi.fn(), requestPasswordReset: vi.fn() };
});
const legacy = vi.hoisted(() => ({ lookupId: vi.fn(), sendRecoveryCode: vi.fn(), recoverPassword: vi.fn() }));
const app = vi.hoisted(() => ({ finishLogin: vi.fn(), showToast: vi.fn() }));
vi.mock("../../utils/authApi", () => api);
vi.mock("../../utils/legacyIdRecoveryApi", () => legacy);
vi.hoisted(() => vi.stubEnv("VITE_LEGACY_ID_RECOVERY", "false"));
vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, type, disabled, "aria-label": ariaLabel }: { children: ReactNode; onClick?: () => void; type?: "button" | "submit" | "reset"; disabled?: boolean; "aria-label"?: string }) =>
    <button type={type ?? "button"} disabled={disabled} aria-label={ariaLabel} onClick={onClick}>{children}</button>,
  IonInput: ({ id, value, onIonInput }: { id: string; value: string; onIonInput: (event: { detail: { value: string } }) => void }) =>
    <input id={id} value={value} onChange={event => onIonInput({ detail: { value: event.target.value } })} />,
  IonCheckbox: () => <input type="checkbox" />,
  IonSpinner: () => null, IonIcon: () => null, IonProgressBar: () => null,
  IonNote: ({ children, className }: { children: ReactNode; className?: string }) => <p className={className}>{children}</p>,
}));

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.setItem("antares_lang", "en");
});
const renderLogin = () => render(<I18nProvider><LoginPage /></I18nProvider>);
const typeInto = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function openEmailRecovery(email = "patient@example.invalid") {
  renderLogin();
  typeInto("Email", email);
  fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
}

function expectNoIdentityRecovery() {
  expect(screen.queryByRole("button", { name: "Recover with your ID" })).toBeNull();
  expect(screen.queryByLabelText("ID number")).toBeNull();
  expect(screen.queryByText(/ID number|identification|cédula/i)).toBeNull();
  expect(legacy.lookupId).not.toHaveBeenCalled();
  expect(legacy.sendRecoveryCode).not.toHaveBeenCalled();
}

describe("email-only account access (AWA-110)", () => {
  it("signs an existing email straight into the app without creating an account", async () => {
    api.loginUser.mockResolvedValue({ accessToken: "fixture", tokenType: "Bearer", expiresIn: 3600 });
    renderLogin();
    typeInto("Email", "  patient@example.invalid ");
    typeInto("Password", "Example123!");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(app.finishLogin).toHaveBeenCalledWith({ email: "patient@example.invalid" }, "app"));
    expect(api.loginUser).toHaveBeenCalledWith("patient@example.invalid", "Example123!", true);
  });

  it("asks for nothing but the email to recover a password", () => {
    openEmailRecovery();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("patient@example.invalid");
    expectNoIdentityRecovery();
  });

  it("sends the reset link in the current language and confirms without revealing the account", async () => {
    api.requestPasswordReset.mockResolvedValue(undefined);
    openEmailRecovery();
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "If an account uses that email, you’ll receive a link to create your password.",
    );
    expect(api.requestPasswordReset).toHaveBeenCalledWith("patient@example.invalid", "en");
    expectNoIdentityRecovery();
  });

  it.each([404, 405, 503])("reports an unavailable reset service (%i) instead of switching to the ID flow", async (status) => {
    api.requestPasswordReset.mockRejectedValue(new api.HttpStatusError("off", status));
    openEmailRecovery();
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByText("Email recovery isn't available right now. Please try again later.")).toBeTruthy();
    expectNoIdentityRecovery();
  });

  it("keeps a generic retry message for other failures", async () => {
    api.requestPasswordReset.mockRejectedValue(new api.HttpStatusError("boom", 500));
    openEmailRecovery();
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByText("We couldn’t request a reset link. Please try again.")).toBeTruthy();
    expectNoIdentityRecovery();
  });

  it("tells patients who used their ID number how to create a password by email", () => {
    renderLogin();
    expect(screen.getByText("Used to sign in with your ID number? Tap “Forgot your password?” and enter your email to create one.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    expect(screen.getByText("We’ll email you a link to create a new password, even if you’ve never had one.")).toBeTruthy();
    expectNoIdentityRecovery();
  });

  it("returns to sign-in from the recovery form", () => {
    openEmailRecovery();
    fireEvent.click(screen.getByRole("button", { name: "Return to login" }));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  });
});
