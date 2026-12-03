import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { LoginPage } from "../LoginPage";

const api = vi.hoisted(() => ({
  loginUser: vi.fn(), lookupId: vi.fn(), sendRecoveryCode: vi.fn(), recoverPassword: vi.fn(),
  requestPasswordReset: vi.fn(), HttpStatusError: class extends Error { status = 0; },
}));
const app = vi.hoisted(() => ({ finishLogin: vi.fn(), showToast: vi.fn() }));
vi.mock("../../utils/authApi", () => api);
vi.mock("../../utils/apiBaseUrl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/apiBaseUrl")>()),
  getAuthBaseUrl: () => "https://auth.example.invalid",
}));
vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, type, disabled, "aria-label": ariaLabel }: { children: ReactNode; onClick?: () => void; type?: "button" | "submit" | "reset"; disabled?: boolean; "aria-label"?: string }) =>
    <button type={type ?? "button"} disabled={disabled} aria-label={ariaLabel} onClick={onClick}>{children}</button>,
  IonInput: ({ id, value, readonly, onIonInput, "aria-invalid": ariaInvalid }: { id: string; value: string; readonly?: boolean; "aria-invalid"?: "true"; onIonInput: (event: { detail: { value: string } }) => void }) =>
    <input id={id} value={value} readOnly={readonly} aria-invalid={ariaInvalid} onChange={event => onIonInput({ detail: { value: event.target.value } })} />,
  IonCheckbox: () => <input type="checkbox" />,
  IonSpinner: () => null, IonIcon: () => null, IonProgressBar: () => null,
}));

const endpoint = "https://auth.example.invalid/api/auth/paid-activation/demo/app/request-activation";
const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  cleanup();
  localStorage.setItem("antares_lang", "en");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const openActivation = (email = "buyer@example.invalid") => {
  render(<I18nProvider><LoginPage /></I18nProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Activate your account" }));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
};
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send activation link" }));

describe("account activation by email", () => {
  it("asks for an email instead of an ID and sends only the email for an eligible membership", async () => {
    fetchMock.mockResolvedValue(reply({ status: "activation_email_requested" }, 202));
    openActivation(" buyer@example.invalid ");
    expect(screen.queryByLabelText("ID number")).toBeNull();
    send();

    const heading = await screen.findByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("status").textContent).toBe("We sent an activation link to buyer@example.invalid.");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(endpoint);
    expect(JSON.parse(init.body as string)).toEqual({ email: "buyer@example.invalid" });
    // La configuración continúa desde el enlace del correo, no desde aquí.
    expect(app.finishLogin).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Password")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(" buyer@example.invalid ");
  });

  it("keeps the request busy and ignores repeat taps until the server answers", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>(resolve => { answer = resolve; }));
    openActivation();
    send();

    const busyButton = await screen.findByRole("button", { name: "Sending link…" });
    expect((busyButton as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Email") as HTMLInputElement).readOnly).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Activate your account" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    answer(reply({ status: "activation_email_requested" }, 202));
    await screen.findByRole("heading", { name: "Check your email" });
  });

  it("rejects a malformed email without calling the server", () => {
    openActivation("not-an-email");
    send();
    expect(screen.getByRole("alert").textContent).toBe("Check the email address; it doesn’t look valid.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["server email validation", 400, "invalid_activation_email", "Check the email address; it doesn’t look valid."],
    ["no active paid membership", 404, "activation_paid_membership_not_found", "We couldn’t find an active paid membership for this email. Use the same email you used to buy your membership."],
    ["an activation already in progress", 409, "activation_in_progress", "An activation is already in progress for this email. Use the link we sent you or wait a few minutes before requesting another."],
    ["the activation rate limit", 429, "activation_rate_limited", "You’ve made too many requests. Wait a few minutes and try again."],
    ["a generic rate limit", 429, undefined, "You’ve made too many requests. Wait a few minutes and try again."],
    ["activation being unavailable", 503, "activation_unavailable", "Activation isn’t available right now. Please try again later."],
    ["an unexpected server error", 500, undefined, "We couldn’t send the request. Check your connection and try again."],
  ])("explains %s without continuing", async (_case, status, code, message) => {
    fetchMock.mockResolvedValue(reply(code ? { code } : {}, status));
    openActivation();
    send();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("heading", { name: "Check your email" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Forgot your password?" })).toBeNull();
    expect((screen.getByRole("button", { name: "Send activation link" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("falls back to a connection message when the network fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    openActivation();
    send();
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn’t send the request. Check your connection and try again.");
  });

  it("sends an already registered email back to sign in or password reset with the email kept", async () => {
    fetchMock.mockResolvedValue(reply({ code: "activation_already_registered" }, 409));
    openActivation("member@example.invalid");
    send();

    expect((await screen.findByRole("alert")).textContent).toBe("This email already has an account. Sign in or reset your password.");
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("member@example.invalid");
    expect(screen.getByRole("button", { name: "Send link" })).toBeTruthy();
  });

  it("returns an already registered email to the ordinary sign-in form", async () => {
    fetchMock.mockResolvedValue(reply({ code: "activation_already_registered" }, 409));
    openActivation("member@example.invalid");
    send();
    await screen.findByRole("alert");

    fireEvent.click(screen.getAllByRole("button", { name: "Log in" })[0]);
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("member@example.invalid");
    expect(screen.getByLabelText("Password")).toBeTruthy();
  });
});
