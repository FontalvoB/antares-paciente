import { afterEach, describe, expect, it, vi } from "vitest";
import { clearDeletedAccountData, requestAccountDeletion } from "../accountDeletion";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe("borrado de cuenta", () => {
  it("envía la confirmación al endpoint autenticado y exige la misma cuenta", async () => {
    const token = `x.${btoa(JSON.stringify({ sub: "owner" }))}.x`;
    sessionStorage.setItem("copp_access_token", token);
    const receipt = { purgeAfter: null, retentionDays: 90 };
    const fetch = vi.fn().mockResolvedValue(Response.json(receipt));
    vi.stubGlobal("fetch", fetch);

    await expect(requestAccountDeletion("another-account")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(fetch).not.toHaveBeenCalled();
    await expect(requestAccountDeletion("owner")).resolves.toEqual(receipt);

    const [url, request] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/auth\/account$/);
    expect(request).toMatchObject({
      method: "DELETE", credentials: "include", cache: "no-store", body: '{"confirmation":"ELIMINAR"}',
    });
    expect(request.headers.get("Authorization")).toBe(`Bearer ${token}`);
  });

  it("borra el almacenamiento de sesión y los datos locales de la app", () => {
    localStorage.setItem("wellness.vitals.example", "data");
    sessionStorage.setItem("copp_access_token", "token");
    clearDeletedAccountData();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
