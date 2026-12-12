import { act, cleanup, renderHook } from "@testing-library/react";
import type { PointerEvent } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useHoldDictation } from "../useHoldDictation";

const mocks = vi.hoisted(() => ({ send: vi.fn(), fail: vi.fn(), stop: vi.fn(), consent: vi.fn(), ready: () => {}, reject: () => {}, update: (_: string) => {} }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "ios" } }));
vi.mock("../../../../utils/legalConsents", () => ({ requireLegalConsent: mocks.consent }));
vi.mock("../dictation", () => ({
  startDictation: (_: string, update: (text: string) => void, _finish: () => void, reject: () => void, ready: () => void) => {
    Object.assign(mocks, { update, reject, ready });
    return mocks.stop;
  },
}));
const event = { isPrimary: true, button: 0, pointerId: 8, currentTarget: {} } as PointerEvent<HTMLElement>;
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); mocks.consent.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
it.each(["release", "cancel", "account", "hidden", "short"])("dictado al soltar · %s", async action => {
  const view = renderHook((id: string) => useHoldDictation(id, "es", true, mocks.send, mocks.fail), { initialProps: "a" });
  act(() => { view.result.current.handlers.onPointerDown(event); });
  await act(async () => { await vi.advanceTimersByTimeAsync(action === "short" ? 20 : 400); });
  if (action !== "short") act(() => { mocks.ready(); mocks.update("Texto de prueba"); });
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
  const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as import("react").MouseEvent;
  expect(view.result.current.consumeClick(click)).toBe(action !== "short");
  expect(view.result.current.consumeClick(click)).toBe(false);
  expect(mocks.send).toHaveBeenCalledTimes(action === "release" ? 1 : 0);
  expect(mocks.stop).toHaveBeenCalledTimes(action === "short" ? 0 : 1);
  expect(view.result.current.preview).toBeNull();
});

it.each(["consent", "native", "denied", "error", "cancel"])("sin envío durante la preparación · %s", async action => {
  let resolve!: () => void;
  if (action === "consent") mocks.consent.mockReturnValueOnce(new Promise<void>(done => { resolve = done; }));
  if (action === "denied") mocks.consent.mockRejectedValueOnce(new Error("denied"));
  const view = renderHook(() => useHoldDictation("a", "es", true, mocks.send, mocks.fail));
  act(() => view.result.current.handlers.onPointerDown(event));
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(view.result.current.preparing).toBe(action !== "denied");
  if (action === "error") {
    act(() => { mocks.ready(); mocks.update("Texto parcial"); });
    expect(view.result.current.preparing).toBe(false);
    act(() => mocks.reject());
  }
  if (action === "native") act(() => mocks.update("Antes del micrófono"));
  if (action === "cancel") act(view.result.current.handlers.onPointerCancel);
  act(() => view.result.current.handlers.onPointerUp(event));
  if (action === "consent") await act(async () => { resolve(); });
  if (action === "native") act(() => { mocks.ready(); mocks.update("Tarde"); });
  expect(view.result.current.preview).toBeNull();
  expect(view.result.current.preparing).toBe(false);
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.fail).toHaveBeenCalledTimes(action === "cancel" ? 0 : 1);
  if (action !== "cancel") expect(mocks.fail).toHaveBeenCalledWith(action === "native" || action === "consent");
});
