import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HealthProvider, useHealth } from "../HealthContext";

const state = vi.hoisted(() => ({
  token: "account-1" as string | null,
  platform: "apple-health",
  invalid: new Set<() => void>(),
  reset: vi.fn(),
}));
vi.mock("@capacitor/app", () => ({ App: { addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }) } }));
vi.mock("../AppContext", () => ({
  useApp: () => ({ user: { id: "account-1" }, flow: "app", screen: "home", navigate: vi.fn() }),
}));
vi.mock("../../utils/features", () => ({ HEALTH_ENABLED: true }));
vi.mock("../../utils/authApi", () => ({
  getAccessToken: () => state.token,
  onSessionInvalid: (listener: () => void) => {
    state.invalid.add(listener);
    return () => state.invalid.delete(listener);
  },
}));
vi.mock("../../utils/sessionIdentity", () => ({ sessionUserId: (token: string | null) => token }));
vi.mock("../../services/health/apple-vitals-runner", () => ({
  resetAppleAnchors: state.reset,
  runAppleVitalsSync: vi.fn().mockResolvedValue({ sent: 0, conflicts: 0, failed: 0 }),
}));
vi.mock("../../services/health/health-service", async original => ({
  ...await original<typeof import("../../services/health/health-service")>(),
  healthSource: () => state.platform,
  isHealthAvailable: vi.fn().mockResolvedValue({ availability: "available" }),
}));

function setup() {
  return renderHook(useHealth, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}><HealthProvider>{children}</HealthProvider></QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  localStorage.clear();
  state.token = "account-1";
  state.platform = "apple-health";
  state.invalid.clear();
  state.reset.mockReset().mockResolvedValue(undefined);
});

describe("Anclas de Apple Salud al cerrar sesión (DISENO §1)", () => {
  it("las borra cuando la sesión vence", () => {
    setup();
    act(() => { state.token = null; state.invalid.forEach(listener => listener()); });
    expect(state.reset).toHaveBeenCalledWith("account-1");
  });

  it("las borra al cerrar sesión desde la app", () => {
    const { unmount } = setup();
    state.token = null;
    unmount();
    expect(state.reset).toHaveBeenCalledWith("account-1");
  });

  it("no las toca si la sesión sigue abierta o no es Apple Salud", () => {
    setup().unmount();
    state.platform = "health-connect";
    setup();
    act(() => { state.token = null; state.invalid.forEach(listener => listener()); });
    expect(state.reset).not.toHaveBeenCalled();
  });

  it("un fallo del plugin no rompe el cierre de sesión", () => {
    state.reset.mockRejectedValue(new Error("unimplemented"));
    setup();
    expect(() => act(() => { state.token = null; state.invalid.forEach(listener => listener()); })).not.toThrow();
  });
});
