import { beforeEach, expect, it, vi } from "vitest";
import { toLocalISODate } from "../../../utils/dates";
import { creditVitals } from "../protocol/credit-vitals";

const api = vi.hoisted(() => ({ account: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("../calendar/motor-plan-api", () => ({ motorPlanUserId: api.account }));
vi.mock("../protocol/protocol-rewards-api", () => ({
  getProtocolRewards: api.get, submitProtocolStep: api.post,
}));

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  api.account.mockReturnValue("qa");
  api.get.mockResolvedValue({ today: { localDate: toLocalISODate(), steps: {} } });
});

it("acredita solo la primera medición local", async () => {
  expect(await creditVitals(undefined, false, new Date())).toBe(10);
  expect(await creditVitals(undefined, false, new Date())).toBe(0);
  expect(api.get).not.toHaveBeenCalled();
});

it("reintenta solo el paso y respeta el recibo del servidor", async () => {
  api.post.mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ receipt: { step: "vitals", amount: 8, created: true } })
    .mockResolvedValueOnce({ receipt: { step: "vitals", amount: 8, created: false } });
  const sync = () => creditVitals("qa", true, new Date());
  await expect(sync()).rejects.toThrow("offline");
  expect(await sync()).toBe(8);
  expect(api.post).toHaveBeenCalledWith("qa", toLocalISODate(), "vitals");
  expect(await sync()).toBe(0);
});

it("no cruza cuentas, días ni pasos ya acreditados o cerrados", async () => {
  const now = new Date();
  await expect(creditVitals(undefined, true, now)).rejects.toThrow();
  await expect(creditVitals("other", true, now)).rejects.toThrow();
  expect(await creditVitals("qa", true, new Date(0))).toBe(0);
  for (const extra of [{ closed: true }, { steps: { vitals: 0 } }, { localDate: "2000-01-01" }]) {
    api.get.mockResolvedValueOnce({ today: { localDate: toLocalISODate(), steps: {}, ...extra } });
    expect(await creditVitals("qa", true, now)).toBe(0);
  }
  api.account.mockReturnValueOnce("qa").mockReturnValueOnce("other");
  await expect(creditVitals("qa", true, now)).rejects.toThrow();
  expect(api.post).not.toHaveBeenCalled();
});
