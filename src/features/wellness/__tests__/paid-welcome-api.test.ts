import { afterEach, describe, expect, it, vi } from "vitest";
import { completePaidWelcome, preparePaidWelcome } from "../activation/paid-welcome-api";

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
});
