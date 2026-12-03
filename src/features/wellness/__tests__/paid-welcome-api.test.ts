import { afterEach, describe, expect, it, vi } from "vitest";
import { completePaidWelcome, preparePaidWelcome, requestPaidAccountActivation, sendPaidActivationOtp, verifyPaidActivationOtp } from "../activation/paid-welcome-api";

vi.mock("../../../utils/apiBaseUrl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/apiBaseUrl")>()),
  getAuthBaseUrl: () => "https://auth.example.invalid",
}));

const route = "https://auth.example.invalid/api/auth/paid-activation/demo/app";
const reply = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
const sent = (fetch: ReturnType<typeof vi.fn>) => {
  const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
  return { url, body: JSON.parse(init.body as string), init };
};

describe("activación de membresía por etapas", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("prepara solo la cuenta y descarta campos que no pertenecen a esta etapa", async () => {
    const fetch = reply({ status: "account_setup_required", email: "a@example.invalid", setupTicket: "ticket", documents: [] });
    vi.stubGlobal("fetch", fetch);
    const setup = await preparePaidWelcome({ paymentId: "p", token: "t" }, new AbortController().signal);

    expect(setup).toEqual({ status: "account_setup_required", email: "a@example.invalid", setupTicket: "ticket" });
    const request = sent(fetch);
    expect(request.url).toBe(route + "/prepare-account");
    expect(request.body).toEqual({ paymentId: "p", token: "t" });
    expect(request.init.credentials).toBe("omit");
  });

  it("rechaza un estado desconocido", async () => {
    vi.stubGlobal("fetch", reply({ status: "setup_required", email: "a@example.invalid", setupTicket: "ticket" }));
    await expect(preparePaidWelcome({ paymentId: "p", token: "t" }, new AbortController().signal)).rejects.toThrow();
  });

  it("completa la cuenta solo con nombre y contraseña", async () => {
    const fetch = reply({ status: "linked" });
    vi.stubGlobal("fetch", fetch);
    await completePaidWelcome("ticket", { firstName: "Ana", lastName: "Prueba", password: "Welcome123!" },
      new AbortController().signal);

    const request = sent(fetch);
    expect(request.url).toBe(route + "/complete-account");
    expect(request.body).toEqual({ setupTicket: "ticket", firstName: "Ana", lastName: "Prueba", password: "Welcome123!" });
  });

  it("conserva el código del servidor para un enlace no válido", async () => {
    vi.stubGlobal("fetch", reply({ code: "invalid_activation_link" }, 400));
    await expect(preparePaidWelcome({ paymentId: "p", token: "t" }, new AbortController().signal))
      .rejects.toMatchObject({ status: 400, code: "invalid_activation_link" });
  });

  it("solicita un OTP de activación por correo y conserva la aceptación genérica", async () => {
    const fetch = reply({ expiresIn: 300 }, 202);
    vi.stubGlobal("fetch", fetch);
    await expect(sendPaidActivationOtp(" a@example.invalid ", "es", new AbortController().signal))
      .resolves.toEqual({ expiresIn: 300 });
    expect(sent(fetch)).toMatchObject({
      url: "https://auth.example.invalid/api/auth/activation/send-otp",
      body: { email: "a@example.invalid", language: "es" },
    });
  });

  it("convierte la prueba de correo al mismo ticket de alta y conserva el código de error", async () => {
    const setup = { status: "account_setup_required", email: "a@example.invalid", setupTicket: "ticket" };
    const fetch = reply(setup);
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await expect(verifyPaidActivationOtp(setup.email, "123456", signal)).resolves.toEqual(setup);
    expect(sent(fetch)).toMatchObject({
      url: "https://auth.example.invalid/api/auth/activation/verify-otp",
      body: { email: setup.email, otp: "123456" },
    });
    vi.stubGlobal("fetch", reply({ code: "activation_proof_invalid" }, 401));
    await expect(verifyPaidActivationOtp(setup.email, "123456", signal))
      .rejects.toMatchObject({ status: 401, code: "activation_proof_invalid" });
  });
  it("pide el enlace de activación solo con el correo y acepta el 202", async () => {
    const fetch = reply({ status: "activation_email_requested" }, 202);
    vi.stubGlobal("fetch", fetch);
    await expect(requestPaidAccountActivation(" a@example.invalid ", new AbortController().signal))
      .resolves.toBeUndefined();
    const request = sent(fetch);
    expect(request.url).toBe(route + "/request-activation");
    expect(request.body).toEqual({ email: "a@example.invalid" });
    expect(request.init.credentials).toBe("omit");
  });

  it("no da por enviada una activación con una respuesta inesperada", async () => {
    vi.stubGlobal("fetch", reply({ status: "account_setup_required" }, 202));
    await expect(requestPaidAccountActivation("a@example.invalid")).rejects.toThrow();
  });

  it("conserva status y código de cada rechazo de activación", async () => {
    vi.stubGlobal("fetch", reply({ code: "activation_paid_membership_not_found" }, 404));
    await expect(requestPaidAccountActivation("a@example.invalid"))
      .rejects.toMatchObject({ status: 404, code: "activation_paid_membership_not_found" });
  });
});
