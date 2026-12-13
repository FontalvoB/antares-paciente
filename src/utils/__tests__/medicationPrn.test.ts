import { expect, it, vi } from "vitest";
import { apiFetch } from "../apiClient";
import { fetchPrn, prnDay, recordPrn } from "../medicationPrn";

vi.mock("../apiClient", () => ({ apiFetch: vi.fn() }));

it("respeta la medianoche de la pauta y rechaza zonas desconocidas", () => {
  const at = Date.parse("2026-12-14T04:59:59.000Z");
  expect(prnDay("America/Bogota", at)).toBe("2026-12-13");
  expect(prnDay("America/Bogota", at + 1000)).toBe("2026-12-14");
  expect(prnDay("Invalid", at)).toBeNull();
});

it("separa los registros de cada pauta y conserva la identidad en la escritura", async () => {
  const api = vi.mocked(apiFetch);
  const signal = new AbortController().signal;
  api.mockResolvedValueOnce([{ id: "a" }]).mockResolvedValueOnce([{ regimenId: "b" }, { regimenId: "a" }]);
  expect(await fetchPrn("user", signal)).toEqual([{ id: "a", history: [{ regimenId: "a" }] }]);
  const body = { clientRequestId: "operation", occurredAt: new Date().toISOString() };
  await recordPrn("user", "a", body);
  expect(api).toHaveBeenLastCalledWith("/api/v1/me/medications/prn/a/intakes", {
    method: "POST", expectedUserId: "user", body,
  });
});
