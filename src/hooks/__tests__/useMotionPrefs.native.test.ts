import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMotionPrefs, useReducedTransparency } from "../useMotionPrefs";

type Preference = { reducedMotion: boolean; reducedTransparency?: boolean };
type Listener = (value: Preference) => void;
const native = vi.hoisted(() => ({
  platform: "android",
  available: true,
  getCurrent: vi.fn<() => Promise<Preference>>(),
  addListener: vi.fn<(name: string, listener: Listener) => Promise<{ remove: () => Promise<void> }>>(),
  remove: vi.fn(async () => {}),
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: {
    getPlatform: () => native.platform,
    isPluginAvailable: () => native.available,
  },
  registerPlugin: () => native,
}));
vi.mock("@capacitor/app", () => ({ App: { addListener: async () => ({ remove: async () => {} }) } }));
vi.mock("framer-motion", () => ({ useReducedMotion: () => false }));

describe("useMotionPrefs con el puente nativo", () => {
  beforeEach(() => {
    native.platform = "android";
    native.available = true;
    native.getCurrent.mockReset().mockResolvedValue({ reducedMotion: true });
    native.addListener.mockReset().mockResolvedValue({ remove: native.remove });
    native.remove.mockClear();
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("combina las preferencias nativas de iOS y actualiza las superficies de vidrio", async () => {
    native.platform = "ios";
    native.getCurrent.mockResolvedValue({ reducedMotion: true, reducedTransparency: false });
    const motion = renderHook(() => useMotionPrefs());
    const glass = renderHook(() => useReducedTransparency());
    await waitFor(() => expect(motion.result.current.reducedMotion).toBe(true));
    expect(glass.result.current).toBe(false);
    expect(native.addListener).toHaveBeenCalledTimes(1);
    const notify = native.addListener.mock.calls[0][1];
    act(() => notify({ reducedMotion: false, reducedTransparency: true }));
    expect(motion.result.current).toMatchObject({ reducedMotion: false, reducedTransparency: true });
    expect(glass.result.current).toBe(true);
    motion.unmount();
    glass.unmount();
  });

  it("relee iOS cuando la WebView vuelve a estar visible sin un evento nativo", async () => {
    native.platform = "ios";
    native.getCurrent.mockResolvedValue({ reducedMotion: false, reducedTransparency: false });
    const hook = renderHook(() => useMotionPrefs());
    await waitFor(() => expect(native.getCurrent).toHaveBeenCalledTimes(1));
    native.getCurrent.mockResolvedValue({ reducedMotion: true, reducedTransparency: true });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(hook.result.current).toMatchObject({ reducedMotion: true, reducedTransparency: true }));
    hook.unmount();
  });

  it("comparte un observador y aplica ambos cambios aunque la consulta web quede congelada", async () => {
    const first = renderHook(() => useMotionPrefs());
    const second = renderHook(() => useMotionPrefs());
    await waitFor(() => expect(first.result.current.reducedMotion).toBe(true));
    expect(native.addListener).toHaveBeenCalledTimes(1);
    const notify = native.addListener.mock.calls[0][1];
    for (const reducedMotion of [false, true]) {
      act(() => notify({ reducedMotion }));
      expect(first.result.current.reducedMotion).toBe(reducedMotion);
      expect(second.result.current.reducedMotion).toBe(reducedMotion);
    }
    first.unmount();
    expect(native.remove).not.toHaveBeenCalled();
    second.unmount();
    await waitFor(() => expect(native.remove).toHaveBeenCalledTimes(1));
  });

  it("un evento del sistema prevalece sobre una lectura inicial que llega tarde", async () => {
    let finishRead!: (value: Preference) => void;
    native.getCurrent.mockImplementation(() => new Promise(resolve => { finishRead = resolve; }));
    const hook = renderHook(() => useMotionPrefs());
    await waitFor(() => expect(native.getCurrent).toHaveBeenCalled());
    act(() => native.addListener.mock.calls[0][1]({ reducedMotion: true }));
    await act(async () => finishRead({ reducedMotion: false }));
    expect(hook.result.current.reducedMotion).toBe(true);
    hook.unmount();
  });

  it("restaura el movimiento aunque Android WebView conserve reduce desde el arranque", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    native.getCurrent.mockResolvedValue({ reducedMotion: false });
    const hook = renderHook(() => useMotionPrefs());
    expect(hook.result.current.reducedMotion).toBe(true);
    await waitFor(() => expect(hook.result.current.reducedMotion).toBe(false));
    hook.unmount();
  });

  it("descarta una suscripción antigua aunque el registro nativo termine después de desmontar", async () => {
    let finishRegistration!: (handle: { remove: () => Promise<void> }) => void;
    native.addListener.mockImplementationOnce(() => new Promise(resolve => { finishRegistration = resolve; }));
    const old = renderHook(() => useMotionPrefs());
    const stale = native.addListener.mock.calls[0][1];
    old.unmount();
    const active = renderHook(() => useMotionPrefs());
    await waitFor(() => expect(active.result.current.reducedMotion).toBe(true));
    await act(async () => {
      finishRegistration({ remove: native.remove });
      stale({ reducedMotion: false });
    });
    expect(active.result.current.reducedMotion).toBe(true);
    expect(native.getCurrent).toHaveBeenCalledTimes(1);
    expect(native.remove).toHaveBeenCalledTimes(1);
    active.unmount();
  });

  it.each([["web", true], ["ios", false], ["android", false]] as const)(
    "conserva la preferencia web en %s con disponibilidad %s",
    (platform, available) => {
      native.platform = platform;
      native.available = available;
      vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
      const hook = renderHook(() => useMotionPrefs());
      expect(hook.result.current.reducedMotion).toBe(true);
      expect(native.addListener).not.toHaveBeenCalled();
      hook.unmount();
    },
  );
});
