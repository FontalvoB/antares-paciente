import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { LoginPage } from "../LoginPage";

const api = vi.hoisted(() => {
  // Réplica mínima del error HTTP real: loginErrorMessage distingue por status.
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
// Build de compatibilidad (VITE_LEGACY_ID_RECOVERY=true) hasta el corte de AWA-110.
vi.hoisted(() => vi.stubEnv("VITE_LEGACY_ID_RECOVERY", "true"));
vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../components/Mascot", () => ({ Mascot: () => null }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("framer-motion", () => ({ useReducedMotion: () => false, AnimatePresence: ({ children }: { children: ReactNode }) => children, motion: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> } }));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, type, "aria-label": ariaLabel }: { children: ReactNode; onClick?: () => void; type?: "button" | "submit" | "reset"; "aria-label"?: string }) => <button type={type ?? "button"} aria-label={ariaLabel} onClick={onClick}>{children}</button>,
  IonInput: ({ id, value, onIonInput }: { id: string; value: string; onIonInput: (event: { detail: { value: string } }) => void }) => <input id={id} value={value} onChange={event => onIonInput({ detail: { value: event.target.value } })} />,
  IonCheckbox: () => <input type="checkbox" />,
  IonSpinner: () => null, IonIcon: () => null, IonProgressBar: () => null,
  IonNote: ({ children }: { children: ReactNode }) => <p>{children}</p>,
}));

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.setItem("antares_lang", "en");
  legacy.lookupId.mockResolvedValue({ firstName: "María", lastName: "García", documentNumber: "QA-ID", contacts: [{ id: "email-id", type: "Email", label: "ma•••@example.invalid" }, { id: "phone-id", type: "Phone", label: "+57•••4567" }] });
  legacy.sendRecoveryCode.mockResolvedValue({ expiresInSeconds: 300 });
  legacy.recoverPassword.mockResolvedValue(undefined);
});
const renderLogin = () => render(<I18nProvider><LoginPage /></I18nProvider>);

describe("English account access", () => {
  it("localizes a rejected backend login without exposing its Spanish response", async () => {
    api.loginUser.mockRejectedValue(new Error("Credenciales inválidas"));
    renderLogin();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "qa@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Example123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(app.showToast).toHaveBeenCalledWith("Invalid credentials", "err"));
  });
  it("tells a network failure apart from wrong credentials", async () => {
    api.loginUser.mockRejectedValue(new TypeError("Failed to fetch"));
    renderLogin();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "qa@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Example123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(app.showToast).toHaveBeenCalledWith("We couldn’t connect. Check your internet connection and try again.", "err"));
  });
  it("keeps the legacy ID recovery in English while the compatibility build is enabled", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    fireEvent.click(screen.getByRole("button", { name: "Recover with your ID" }));
    fireEvent.change(await screen.findByLabelText("ID number"), { target: { value: "QA-ID" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm identity" }));
    await screen.findByText("We found 2 contact methods linked to your ID.");
    fireEvent.click(screen.getAllByRole("radio")[0]);
    await screen.findByLabelText("Digit 1");
    expect(legacy.sendRecoveryCode).toHaveBeenCalledWith("QA-ID", "email-id", "en");
    fireEvent.change(screen.getByLabelText("Digit 1"), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "Example123!" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "Example123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(legacy.recoverPassword).toHaveBeenCalledWith("QA-ID", "email-id", "123456", "Example123!", "en"));
    await waitFor(() => expect(app.showToast).toHaveBeenCalledWith("Password updated. Sign in with your new password.", "ok"));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  });
  it("falls back to the ID recovery only when the email reset service is unavailable", async () => {
    api.requestPasswordReset.mockRejectedValue(new api.HttpStatusError("off", 503));
    renderLogin();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "qa@example.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByLabelText("ID number")).toBeTruthy();
    expect(api.requestPasswordReset).toHaveBeenCalledWith("qa@example.invalid", "en");
  });
});
