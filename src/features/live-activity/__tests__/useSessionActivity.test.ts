import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useSessionActivity } from "../useSessionActivity";

const bridge = vi.hoisted(() => ({
  available: vi.fn(), sync: vi.fn(), stop: vi.fn(), addListener: vi.fn(), remove: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isPluginAvailable: bridge.available }, registerPlugin: () => bridge,
}));
const state = { language: "es" as const, title: "Caminar", next: "Movilidad", deadline: 1700000000000, dose: false };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("no llama a ActivityKit en la distribución sin extensión", () => {
  bridge.available.mockReturnValue(false);
  renderHook(() => useSessionActivity(state, vi.fn()));
  expect(bridge.sync).not.toHaveBeenCalled();
  expect(bridge.addListener).not.toHaveBeenCalled();
});

it("sincroniza solo transiciones, ignora controles ajenos y finaliza al salir", async () => {
  bridge.available.mockReturnValue(true);
  bridge.addListener.mockResolvedValue({ remove: bridge.remove });
  bridge.sync.mockResolvedValue({ id: "one" });
  const control = vi.fn();
  const view = renderHook(({ pausedSeconds }: { pausedSeconds?: number }) =>
    useSessionActivity({ ...state, pausedSeconds }, control), { initialProps: {} });
  await waitFor(() => expect(bridge.sync).toHaveBeenCalledTimes(1));
  view.rerender({});
  await act(async () => {});
  expect(bridge.sync).toHaveBeenCalledTimes(1);
  const listener = bridge.addListener.mock.calls[0][1];
  listener({ id: "other", finish: true });
  expect(control).not.toHaveBeenCalled();
  listener({ id: "one", paused: true, remaining: 39 });
  expect(control).toHaveBeenCalledTimes(1);
  view.rerender({ pausedSeconds: 39 });
  await waitFor(() => expect(bridge.sync).toHaveBeenLastCalledWith({ ...state, pausedSeconds: 39 }));
  view.unmount();
  await waitFor(() => expect(bridge.stop).toHaveBeenCalledWith({ id: "one" }));
  expect(bridge.remove).toHaveBeenCalledOnce();
});

it("permite restablecer el control de la toma cuando iOS deniega la actividad", async () => {
  bridge.available.mockReturnValue(true);
  bridge.addListener.mockResolvedValue({ remove: bridge.remove });
  bridge.sync.mockRejectedValueOnce(new Error("unavailable"));
  const unavailable = vi.fn();
  renderHook(() => useSessionActivity({ ...state, dose: true }, vi.fn(), unavailable));
  await waitFor(() => expect(unavailable).toHaveBeenCalledOnce());
});
