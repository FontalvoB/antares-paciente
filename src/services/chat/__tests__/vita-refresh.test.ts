import { expect, it, vi } from "vitest";
import { refreshVitaCapture, VITA_INTAKE_REFRESH } from "../vita-refresh";

const mocks = vi.hoisted(() => ({
  invalidate: vi.fn().mockResolvedValue(undefined),
  rewards: vi.fn().mockResolvedValue({ days: [] }),
  user: "a",
}));
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => null }));
vi.mock("../../../utils/sessionIdentity", () => ({ sessionUserId: () => mocks.user }));
vi.mock("../../../utils/queryClient", () => ({ queryClient: { invalidateQueries: mocks.invalidate } }));
vi.mock("../../../features/wellness/calendar/useMotorDay", () => ({ MOTOR_DAY_REFRESH: "day" }));
vi.mock("../../../features/wellness/calendar/motor-plan-api", () => ({ MOTOR_CLOSURE_CONFIRMED: "closed" }));
vi.mock("../../../features/wellness/protocol/protocol-rewards-api", () => ({
  getProtocolRewards: mocks.rewards, PROTOCOL_REWARDS_UPDATED: "rewards",
}));

it("refresca una sola vez por recibo y descarta respuestas de otra cuenta", async () => {
  const dispatch = vi.spyOn(window, "dispatchEvent");
  try {
    refreshVitaCapture("a", "one", "record_water");
    refreshVitaCapture("a", "one", "record_water");
    expect(mocks.invalidate.mock.calls.map(([o]) => o.queryKey)).toEqual([["program"], ["me", "nutrition-plan"]]);
    expect(dispatch.mock.calls.map(([event]) => event.type)).toEqual([VITA_INTAKE_REFRESH, "day"]);
    mocks.user = "b";
    await Promise.resolve();
    expect(dispatch).toHaveBeenCalledTimes(2);
    refreshVitaCapture("a", "two", "record_measurement");
    expect(mocks.invalidate).toHaveBeenCalledTimes(2);
    refreshVitaCapture("b", "one", "record_medication_dose");
    await Promise.resolve();
    expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["medications", "workspace", "b"] });
    expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["medications", "inventory", "b"] });
    expect(dispatch.mock.calls.at(-1)?.[0].type).toBe("rewards");
    refreshVitaCapture("b", "three", "close_day");
    expect(dispatch.mock.calls.at(-1)?.[0].type).toBe("closed");
    expect(mocks.rewards).toHaveBeenCalledTimes(2);
  } finally {
    dispatch.mockRestore();
  }
});
