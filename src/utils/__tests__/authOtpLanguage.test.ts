import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recoverPassword, sendRecoveryCode } from "../legacyIdRecoveryApi";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ expiresInSeconds: 300 }) });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const body = () => JSON.parse(String(fetchMock.mock.calls.at(-1)![1].body));

describe("legacy ID recovery language metadata (compatibility until the AWA-110 cutover)", () => {
  it("keeps Spanish as the default for existing API callers", async () => {
    await sendRecoveryCode("QA-ID", "email");
    expect(body().language).toBe("es");
  });
  it("passes English through recovery without changing the application audience", async () => {
    await sendRecoveryCode("QA-ID", "phone", "en");
    expect(body()).toEqual({ documentNumber: "QA-ID", contactId: "phone", application: "app", language: "en" });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/recovery-code$/);
    await recoverPassword("QA-ID", "phone", "123456", "Example123!", "en");
    expect(body()).toEqual({ documentNumber: "QA-ID", contactId: "phone", otp: "123456", newPassword: "Example123!", application: "app", language: "en" });
  });
});
