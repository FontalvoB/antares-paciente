import { act, cleanup, renderHook } from "@testing-library/react";
import type { PointerEvent } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useHoldDictation } from "../useHoldDictation";

const mocks = vi.hoisted(() => ({ send: vi.fn(), fail: vi.fn(), stop: vi.fn(), update: (_: string) => {} }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "ios" } }));
vi.mock("../../../../utils/legalConsents", () => ({ requireLegalConsent: async () => {} }));
vi.mock("../dictation", () => ({
  startDictation: (_: string, update: (text: string) => void) => { mocks.update = update; return mocks.stop; },
}));
const event = { isPrimary: true, button: 0, pointerId: 8, currentTarget: {} } as PointerEvent<HTMLElement>;
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
it.each(["release", "cancel", "account", "hidden", "short"])("dictado al soltar · %s", async action => {
  const view = renderHook((id: string) => useHoldDictation(id, "es", true, mocks.send, mocks.fail), { initialProps: "a" });
  act(() => { view.result.current.handlers.onPointerDown(event); });
  await act(async () => { await vi.advanceTimersByTimeAsync(action === "short" ? 20 : 400); });
  if (action !== "short") act(() => mocks.update("Texto de prueba"));
  if (action === "cancel") act(view.result.current.handlers.onPointerCancel);
  if (action === "account") view.rerender("b");
  if (action === "hidden") {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    hidden.mockRestore();
  }
  act(() => {
    view.result.current.handlers.onPointerUp(event);
    view.result.current.handlers.onPointerUp(event);
  });
  expect(mocks.send).toHaveBeenCalledTimes(action === "release" ? 1 : 0);
  expect(mocks.stop).toHaveBeenCalledTimes(action === "short" ? 0 : 1);
  expect(view.result.current.preview).toBeNull();
});
