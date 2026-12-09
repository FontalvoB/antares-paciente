import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmPasswordReset } from "../authApi";

vi.mock("../apiBaseUrl", () => ({ getAuthBaseUrl: () => "https://gateway.example.test", getApplicationCode: () => "app" }));
const native = vi.hoisted(() => ({ enabled: vi.fn(() => false), post: vi.fn() }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: native.enabled, getPlatform: () => "ios" },
  CapacitorHttp: { post: native.post },
}));

const input = {
  userId: "3e0e5cc6-21ff-4fd7-8322-7b1afbd99f28",
  token: "synthetic_reset_only",
  newPassword: "synthetic-Test1!",
};

describe("in-app password reset request", () => {
  beforeEach(() => {
    native.enabled.mockReturnValue(false);
    native.post.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("uses only the fixed gateway path and keeps reset credentials out of the URL and session", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    await confirmPasswordReset(input);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("https://gateway.example.test/api/auth/account/password-reset/confirm", expect.objectContaining({
      method: "POST", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    }));
  });

  it("does not turn a generic accepted response into a successful reset", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 202 })));
    await expect(confirmPasswordReset(input)).rejects.toMatchObject({ status: 202 });
  });

  it("exposes the known server code without echoing provider details", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      code: "invalid_reset_link", detail: input.token,
    }), { status: 400 })));
    await expect(confirmPasswordReset(input)).rejects.toMatchObject({
      status: 400, code: "invalid_reset_link", message: expect.not.stringContaining(input.token),
    });
  });

  it("uses the iOS HTTP bridge without forwarding the reset to a redirect", async () => {
    native.enabled.mockReturnValue(true);
    native.post.mockResolvedValue({ status: 307, data: { detail: input.token } });
    await expect(confirmPasswordReset(input)).rejects.toMatchObject({ status: 307, message: expect.not.stringContaining(input.token) });
    expect(native.post).toHaveBeenCalledWith(expect.objectContaining({
      url: "https://gateway.example.test/api/auth/account/password-reset/confirm",
      disableRedirects: true,
      data: input,
    }));
  });

  it("does not dispatch a canceled request to iOS", async () => {
    native.enabled.mockReturnValue(true);
    await expect(confirmPasswordReset(input, AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
    expect(native.post).not.toHaveBeenCalled();
  });
});
