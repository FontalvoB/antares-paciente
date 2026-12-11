import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { LoginPage } from "../LoginPage";

const api = vi.hoisted(() => ({
  loginUser: vi.fn(), authenticateEmail: vi.fn(), persistAccessToken: vi.fn(), lookupId: vi.fn(), sendRecoveryCode: vi.fn(), recoverPassword: vi.fn(),
  requestPasswordReset: vi.fn(), HttpStatusError: class extends Error { status = 0; },
}));
const app = vi.hoisted(() => ({ finishLogin: vi.fn(), showToast: vi.fn() }));
vi.mock("../../utils/authApi", () => api);
vi.mock("../../utils/apiBaseUrl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/apiBaseUrl")>()),
  getAuthBaseUrl: () => "https://auth.example.invalid",
}));
vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../components/LanguageToggle", () => ({
  LanguageToggle: () => <button type="button" aria-label="Cambiar idioma">ES</button>,
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));
type FakeInputProps = {
  id: string; value: string; readonly?: boolean; type?: string;
  "aria-invalid"?: "true"; "aria-describedby"?: string;
  onIonInput?: (event: { detail: { value: string } }) => void;
  onIonFocus?: () => void; onIonBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  ref?: Ref<HTMLInputElement>;
};
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, onMouseDown, type, disabled, "aria-label": ariaLabel }: { children: ReactNode; onClick?: () => void; onMouseDown?: (event: MouseEvent) => void; type?: "button" | "submit" | "reset"; disabled?: boolean; "aria-label"?: string }) =>
    <button type={type ?? "button"} disabled={disabled} aria-label={ariaLabel} onClick={onClick} onMouseDown={onMouseDown}>{children}</button>,
  IonInput: ({ id, value, readonly, type, onIonInput, onIonFocus, onIonBlur, onKeyDown, ref, "aria-invalid": ariaInvalid, "aria-describedby": describedBy }: FakeInputProps) =>
    <input ref={ref} id={id} type={type === "password" ? "password" : "text"} value={value} readOnly={readonly}
      aria-invalid={ariaInvalid} aria-describedby={describedBy} onFocus={onIonFocus} onBlur={onIonBlur} onKeyDown={onKeyDown}
      onChange={event => onIonInput?.({ detail: { value: event.target.value } })} />,
  IonCheckbox: () => <input type="checkbox" />,
  IonSpinner: () => null, IonIcon: () => null, IonProgressBar: () => null,
  IonNote: ({ children }: { children: ReactNode }) => <p>{children}</p>,
}));

const base = "https://auth.example.invalid/api/auth/paid-activation/demo/app";
const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const eligible = (codeAvailable = true) => reply({ status: "eligible", codeAvailable }, 200);
const requestAt = (index: number) => {
  const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
  return { url, body: JSON.parse(init.body as string) };
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.setItem("antares_lang", "en");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const typeInto = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const valueOf = (label: string | RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;

const openActivation = (email = "buyer@example.invalid") => {
  render(<I18nProvider><LoginPage /></I18nProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Activate your account" }));
  typeInto("Email", email);
};
const check = () => fireEvent.click(screen.getByRole("button", { name: "Continue" }));
const create = () => fireEvent.click(screen.getByRole("button", { name: "Create account" }));

async function reachDetails(email = "buyer@example.invalid") {
  fetchMock.mockResolvedValueOnce(eligible());
  openActivation(email);
  expect(screen.getByText("Enter the email you used to buy your membership.")).toBeTruthy();
  check();
  await screen.findByRole("heading", { name: "Create your account" });
  expect(screen.getByText("Enter your details and the code from your purchase.")).toBeTruthy();
}

function fillDetails({ code = "abcd-1234", password = "Welcome123!", confirm = undefined as string | undefined } = {}) {
  confirm ??= password;
  typeInto("Name", "Ana");
  typeInto("Last name", "Prueba");
  typeInto("Activation code", code);
  typeInto("New password", password);
  typeInto("Confirm password", confirm);
}

describe("paid account activation with a purchase code", () => {
  it("checks the email, then creates the account on the same screen with the exact body", async () => {
    await reachDetails(" buyer@example.invalid ");
    expect(requestAt(0)).toEqual({ url: base + "/check-activation", body: { email: "buyer@example.invalid" } });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Create your account" })));

    const fixed = screen.getByLabelText("Membership email") as HTMLInputElement;
    expect(fixed.value).toBe("buyer@example.invalid");
    expect(fixed.readOnly).toBe(true);

    fillDetails({ code: "abcd1234" });
    expect(valueOf("Activation code")).toBe("ABCD-1234");
    fetchMock.mockResolvedValueOnce(reply({ status: "linked" }, 200));
    api.authenticateEmail.mockResolvedValueOnce({ accessToken: "new-session" });
    create();

    // AWA-110: la cuenta nueva entra con la contraseña que acaba de crear, por la
    // misma ruta que el acceso normal (documentos y cuestionario siguen después).
    await vi.waitFor(() => expect(app.finishLogin).toHaveBeenCalledWith({ email: "buyer@example.invalid" }, "app"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestAt(1)).toEqual({
      url: base + "/complete-manual",
      body: { email: "buyer@example.invalid", code: "ABCD-1234", firstName: "Ana", lastName: "Prueba", password: "Welcome123!" },
    });
    expect(api.authenticateEmail).toHaveBeenCalledWith("buyer@example.invalid", "Welcome123!", true, expect.any(AbortSignal));
    expect(api.persistAccessToken).toHaveBeenCalledWith("new-session");
    expect(api.persistAccessToken.mock.invocationCallOrder[0]).toBeLessThan(app.finishLogin.mock.invocationCallOrder[0]);
    expect(screen.queryByRole("heading", { name: "Your account is ready" })).toBeNull();
  });

  it("if the automatic sign-in fails, the created account goes to the ordinary sign-in", async () => {
    await reachDetails();
    fillDetails();
    fetchMock.mockResolvedValueOnce(reply({ status: "linked" }, 200));
    api.authenticateEmail.mockRejectedValueOnce(new Error("offline"));
    create();

    await screen.findByRole("heading", { name: "Your account is ready" });
    expect(screen.getByRole("status").textContent).toBe("Sign in with buyer@example.invalid and the password you just created.");
    expect(app.finishLogin).not.toHaveBeenCalled();
    expect(api.persistAccessToken).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(valueOf("Email")).toBe("buyer@example.invalid");
    expect(valueOf("Password")).toBe("");
  });

  it("keeps the check busy and ignores repeat taps until the server answers", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>(resolve => { answer = resolve; }));
    openActivation();
    check();

    const busyButton = await screen.findByRole("button", { name: "Checking…" });
    expect((busyButton as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Email") as HTMLInputElement).readOnly).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Activate your account" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    answer(eligible());
    await screen.findByRole("heading", { name: "Create your account" });
  });

  it("rejects a malformed email without calling the server", () => {
    openActivation("not-an-email");
    check();
    expect(screen.getByRole("alert").textContent).toBe("Check the email address; it doesn’t look valid.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("points a historical purchase without a code to the original welcome link and sends nothing", async () => {
    fetchMock.mockResolvedValueOnce(eligible(false));
    openActivation();
    check();

    await screen.findByRole("heading", { name: "Activate your account from your welcome email" });
    expect(screen.getByRole("status").textContent).toContain("buyer@example.invalid");
    expect(screen.queryByLabelText("Activation code")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(valueOf("Email")).toBe("buyer@example.invalid");
  });

  it.each([
    ["server email validation", 400, "invalid_activation_email", "Check the email address; it doesn’t look valid."],
    ["no active paid membership", 404, "activation_paid_membership_not_found", "We couldn’t find an active paid membership for this email. Use the same email you used to buy your membership."],
    ["the activation rate limit", 429, "activation_rate_limited", "You’ve made too many requests. Wait a few minutes and try again."],
    ["a generic rate limit", 429, undefined, "You’ve made too many requests. Wait a few minutes and try again."],
    ["activation being unavailable", 503, "activation_unavailable", "Activation isn’t available right now. Please try again later."],
    ["an unexpected server error", 500, undefined, "We couldn’t check your email. Check your connection and try again."],
  ])("explains %s on the email check without continuing", async (_case, status, code, message) => {
    fetchMock.mockResolvedValue(reply(code ? { code } : {}, status));
    openActivation();
    check();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("heading", { name: "Create your account" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Forgot your password?" })).toBeNull();
    expect((screen.getByRole("button", { name: "Continue" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("falls back to a connection message when the network fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    openActivation();
    check();
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn’t check your email. Check your connection and try again.");
  });

  it("sends an already registered email to its welcome link or password reset with the email kept", async () => {
    fetchMock.mockResolvedValue(reply({ code: "activation_already_registered" }, 409));
    openActivation("member@example.invalid");
    check();

    expect((await screen.findByRole("alert")).textContent).toBe("This email already has an account. To add a new purchase, open its welcome email and tap the button. If it’s already active, sign in.");
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    expect(valueOf("Email")).toBe("member@example.invalid");
    expect(screen.getByRole("button", { name: "Send link" })).toBeTruthy();
  });

  it("returns an already registered email to the ordinary sign-in form", async () => {
    fetchMock.mockResolvedValue(reply({ code: "activation_already_registered" }, 409));
    openActivation("member@example.invalid");
    check();
    await screen.findByRole("alert");

    fireEvent.click(screen.getAllByRole("button", { name: "Log in" })[0]);
    expect(valueOf("Email")).toBe("member@example.invalid");
    expect(screen.getByLabelText("Password")).toBeTruthy();
  });

  it.each([
    ["missing names", () => { typeInto("Activation code", "ABCD1234"); typeInto("New password", "Welcome123!"); typeInto("Confirm password", "Welcome123!"); },
      "Enter your first and last name.", "Name"],
    ["an incomplete code", () => fillDetails({ code: "ABC1" }), "Enter the 8-character code from your purchase, for example ABCD-1234.", "Activation code"],
    ["a weak password", () => fillDetails({ password: "welcome" }), "Your password doesn’t meet the requirements.", "New password"],
    ["mismatched passwords", () => fillDetails({ confirm: "Welcome123?" }), "Passwords don't match.", "Confirm password"],
  ])("blocks %s locally without calling the server", async (_case, fill, message, field) => {
    await reachDetails();
    fill();
    create();
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(screen.getByLabelText(field).getAttribute("aria-invalid")).toBe("true");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a wrong or expired code", 400, "invalid_activation_code", "The code isn’t valid or has expired. Check your purchase code and try again.", "Activation code"],
    ["the password policy", 400, "password_policy", "Your password doesn’t meet the requirements.", "New password"],
    ["invalid contact details", 400, "invalid_contact_details", "Enter your first and last name.", "Name"],
    ["a lost paid membership", 404, "activation_paid_membership_not_found", "We couldn’t find an active paid membership for this email. Use the same email you used to buy your membership.", null],
    ["the rate limit", 429, "activation_rate_limited", "You’ve made too many requests. Wait a few minutes and try again.", null],
    ["activation being unavailable", 503, "activation_unavailable", "Activation isn’t available right now. Please try again later.", null],
    ["an unexpected server error", 500, undefined, "We couldn’t create your account. Check your connection and try again.", null],
  ])("explains %s on completion and keeps every input", async (_case, status, code, message, field) => {
    await reachDetails();
    fillDetails();
    fetchMock.mockResolvedValueOnce(reply(code ? { code } : {}, status));
    create();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    if (field) expect(screen.getByLabelText(field).getAttribute("aria-invalid")).toBe("true");
    expect(valueOf("Membership email")).toBe("buyer@example.invalid");
    expect(valueOf("Name")).toBe("Ana");
    expect(valueOf("Last name")).toBe("Prueba");
    expect(valueOf("Activation code")).toBe("ABCD-1234");
    expect(valueOf("New password")).toBe("Welcome123!");
    expect(valueOf("Confirm password")).toBe("Welcome123!");
    expect((screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("heading", { name: "Your account is ready" })).toBeNull();
  });

  it("offers sign in or reset when another device registered the email first", async () => {
    await reachDetails("member@example.invalid");
    fillDetails();
    fetchMock.mockResolvedValueOnce(reply({ code: "activation_already_registered" }, 409));
    create();

    expect((await screen.findByRole("alert")).textContent).toBe("This email already has an account. To add a new purchase, open its welcome email and tap the button. If it’s already active, sign in.");
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(valueOf("Email")).toBe("member@example.invalid");
  });

  it("shows the password checklist only while the new password is being edited", async () => {
    await reachDetails();
    const reqs = document.getElementById("activation-reqs") as HTMLUListElement;
    const password = screen.getByLabelText("New password") as HTMLInputElement;
    const confirm = screen.getByLabelText("Confirm password") as HTMLInputElement;
    // Sigue siendo la descripción accesible del campo aunque esté oculta.
    expect(password.getAttribute("aria-describedby")).toBe("activation-reqs");
    expect(reqs.hidden).toBe(true);

    act(() => password.focus());
    expect(reqs.hidden).toBe(false);
    typeInto("New password", "Welcome123!");
    // Escribir no mueve el foco aunque se cumplan todos los requisitos.
    expect(document.activeElement).toBe(password);
    expect(reqs.textContent).toContain("8 characters or more");

    // El ojo no saca el foco del campo y la lista sigue a la vista.
    const eyeDown = fireEvent.mouseDown(screen.getByRole("button", { name: "Show password" }));
    expect(eyeDown).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByRole("button", { name: "Hide password" })).toBeTruthy();

    act(() => confirm.focus());
    expect(reqs.hidden).toBe(true);
    act(() => password.focus());
    expect(reqs.hidden).toBe(false);
    act(() => password.blur());
    expect(reqs.hidden).toBe(true);
  });

  it("moves from the new password to the confirmation with Enter without submitting", async () => {
    await reachDetails();
    const password = screen.getByLabelText("New password") as HTMLInputElement;
    const confirm = screen.getByLabelText("Confirm password") as HTMLInputElement;
    const submit = vi.fn();
    screen.getByRole("form", { name: "Create your account" }).addEventListener("submit", submit);
    act(() => password.focus());
    typeInto("New password", "Welcome123!");

    // Mientras un IME compone, Enter no avanza.
    fireEvent.keyDown(password, { key: "Enter", isComposing: true });
    expect(document.activeElement).toBe(password);

    const notCancelled = fireEvent.keyDown(password, { key: "Enter" });
    expect(notCancelled).toBe(false);
    expect(document.activeElement).toBe(confirm);
    expect((document.getElementById("activation-reqs") as HTMLUListElement).hidden).toBe(true);
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the checklist visible after a password requirement error", async () => {
    await reachDetails();
    fillDetails({ password: "welcome" });
    create();
    expect(screen.getByRole("alert").textContent).toBe("Your password doesn’t meet the requirements.");
    expect((document.getElementById("activation-reqs") as HTMLUListElement).hidden).toBe(false);
  });

  it("lets the patient change the email, which requires a new eligibility check", async () => {
    await reachDetails();
    fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    typeInto("Email", "other@example.invalid");
    fetchMock.mockResolvedValueOnce(eligible());
    check();
    await screen.findByRole("heading", { name: "Create your account" });
    expect(requestAt(1).body).toEqual({ email: "other@example.invalid" });
    expect(valueOf("Membership email")).toBe("other@example.invalid");
  });

  it("shows the same flow in Spanish", async () => {
    localStorage.setItem("antares_lang", "es");
    fetchMock.mockResolvedValueOnce(eligible());
    render(<I18nProvider><LoginPage /></I18nProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Activa tu cuenta" }));
    expect(screen.getByText("Ingresa el correo que usaste para comprar tu membresía.")).toBeTruthy();
    // Fila superior de activación: un único selector de idioma visible y el
    // volver accesible por nombre.
    expect(screen.getAllByRole("button", { name: "Cambiar idioma" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Volver" })).toBeTruthy();
    typeInto("Correo electrónico", "comprador@example.invalid");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByRole("heading", { name: "Crea tu cuenta" });
    expect(screen.getByText("Completa tus datos e ingresa el código de tu compra.")).toBeTruthy();
    expect(screen.getByLabelText("Código de activación")).toBeTruthy();
    fetchMock.mockResolvedValueOnce(reply({ code: "invalid_activation_code" }, 400));
    typeInto("Nombre", "Ana");
    typeInto("Apellido", "Prueba");
    typeInto("Código de activación", "abcd1234");
    typeInto("Nueva contraseña", "Welcome123!");
    typeInto("Confirmar contraseña", "Welcome123!");
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect((await screen.findByRole("alert")).textContent)
      .toBe("El código no es válido o ya venció. Revisa el código de tu compra e inténtalo de nuevo.");
  });
});
