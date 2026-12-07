import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  record: vi.fn(),
  observe: vi.fn(),
  account: "92164b35-ccd3-4bf6-ab75-872f6e777914" as string | null,
}));

vi.mock("../../../../utils/apiClient", () => ({ apiFetch: mocks.apiFetch }));
vi.mock("../../calendar/motor-plan-api", () => ({ motorPlanUserId: () => mocks.account }));
vi.mock("../../analytics/pilot-analytics", () => ({
  recordPilotEvent: mocks.record,
  observePilotRewards: mocks.observe,
}));

import { closeProtocolDay, getProtocolRewards, submitProtocolStep, type ProtocolRewards } from "../protocol-rewards-api";

const ACCOUNT = "92164b35-ccd3-4bf6-ab75-872f6e777914";
const DAY = "2026-12-07";

function snapshot(receipt: ProtocolRewards["receipt"], closed = false): ProtocolRewards {
  return {
    today: { localDate: DAY, steps: {}, bonus: 0, closed },
    balance: 10, legacyBalance: 0, level: 1, levelName: "Inicio", streak: 1, longestStreak: 1, history: [], receipt,
  };
}

beforeEach(() => {
  mocks.apiFetch.mockReset();
  mocks.record.mockReset();
  mocks.observe.mockReset();
  mocks.account = ACCOUNT;
});

describe("protocol rewards analytics (AWA-170)", () => {
  it("maps a newly credited step to paso_completado and the chest to cofre_abierto", async () => {
    mocks.apiFetch.mockResolvedValueOnce(snapshot({ step: "diet", amount: 10, created: true }))
      .mockResolvedValueOnce(snapshot({ step: "emotional", amount: 10, created: true }))
      .mockResolvedValueOnce(snapshot({ step: "chest", amount: 50, created: true }));
    await submitProtocolStep(ACCOUNT, DAY, "diet");
    await submitProtocolStep(ACCOUNT, DAY, "emotional");
    await submitProtocolStep(ACCOUNT, DAY, "chest");
    expect(mocks.record.mock.calls).toEqual([
      [{ name: "paso_completado", properties: { paso: "nutrition" } }, `paso:diet:${DAY}`, ACCOUNT],
      [{ name: "paso_completado", properties: { paso: "mindfulness" } }, `paso:emotional:${DAY}`, ACCOUNT],
      [{ name: "cofre_abierto" }, `cofre:${DAY}`, ACCOUNT],
    ]);
    expect(mocks.observe).toHaveBeenCalledTimes(3);
  });

  it("does not count a replayed or mismatched receipt, a failed write, or another account", async () => {
    mocks.apiFetch.mockResolvedValueOnce(snapshot({ step: "diet", amount: 10, created: false }))
      .mockResolvedValueOnce(snapshot({ step: "exercise", amount: 10, created: true }))
      .mockResolvedValueOnce(snapshot(null))
      .mockRejectedValueOnce(new Error("offline"));
    await submitProtocolStep(ACCOUNT, DAY, "diet");
    await submitProtocolStep(ACCOUNT, DAY, "diet");
    await submitProtocolStep(ACCOUNT, DAY, "vitals");
    await expect(submitProtocolStep(ACCOUNT, DAY, "vitals")).rejects.toThrow("offline");
    mocks.apiFetch.mockResolvedValueOnce(snapshot({ step: "vitals", amount: 10, created: true }));
    mocks.account = "6b10fdff-8948-4840-9199-b5cb33ef3827";
    await expect(submitProtocolStep(ACCOUNT, DAY, "vitals")).rejects.toThrow();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("records the confirmed day closure and observes every snapshot read", async () => {
    mocks.apiFetch.mockResolvedValueOnce(snapshot(null, true)).mockResolvedValueOnce(snapshot(null));
    await closeProtocolDay(ACCOUNT, DAY);
    const read = await getProtocolRewards(ACCOUNT);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith({ name: "protocolo_completado" }, `protocolo:${DAY}`, ACCOUNT);
    expect(mocks.observe).toHaveBeenLastCalledWith(ACCOUNT, read);
  });
});
