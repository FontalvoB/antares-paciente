import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HealthProvider, useHealth } from "../HealthContext";
import { HealthError } from "../../services/health/health-service";
import { toLocalISODate } from "../../utils/dates";
import { saveWellnessConsent } from "../../features/wellness/privacy/privacy-consent-store";

const state = vi.hoisted(() => ({
  status: vi.fn(), read: vi.fn(), request: vi.fn(), persist: vi.fn(),
  listener: vi.fn(), remove: vi.fn(), navigate: vi.fn(), platform: "health-connect", token: "account-1",
}));
vi.mock("@capacitor/app", () => ({ App: { addListener: state.listener } }));
vi.mock("../AppContext", () => ({
  useApp: () => ({ user: { id: state.token }, flow: "app", screen: "health-accessory", navigate: state.navigate }),
}));
vi.mock("../../utils/features", () => ({ HEALTH_ENABLED: true }));
vi.mock("../../utils/authApi", () => ({
  getAccessToken: () => state.token,
  onSessionInvalid: () => () => {},
}));
const record = vi.hoisted(() => vi.fn());
vi.mock("../../features/wellness/analytics/pilot-analytics", () => ({ recordPilotEvent: record }));
vi.mock("../../utils/sessionIdentity", () => ({ sessionUserId: (token: string) => token }));
vi.mock("../../services/health/health-service", async original => ({
  ...await original<typeof import("../../services/health/health-service")>(),
  healthSource: () => state.platform,
  getHealthPermission: (status: { granted?: string[] }, requested: boolean) =>
    !requested ? "not-requested" : state.platform === "apple-health" ? "unknown"
      : status.granted?.length ? "granted" : "denied",
  isHealthAvailable: state.status,
  requestHealthPermissions: state.request,
  readHealthData: state.read,
  persistHealthDay: state.persist,
}));

function setup() {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const hook = renderHook(useHealth, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}><HealthProvider>{children}</HealthProvider></QueryClientProvider>
    ),
  });
  return { ...hook, invalidate };
}

beforeEach(() => {
  record.mockReset();
  localStorage.clear();
  state.platform = "health-connect";
  state.token = "account-1";
  state.status.mockResolvedValue({ availability: "available", granted: ["steps"] });
  state.request.mockResolvedValue(undefined);
  state.listener.mockResolvedValue({ remove: state.remove });
  state.read.mockRejectedValue(new HealthError("no-data"));
  state.persist.mockImplementation(async ({ recordedAt }) => ({ date: toLocalISODate(new Date(recordedAt)) }));
});

const today = () => toLocalISODate(new Date());
const steps = async (from: Date) => {
  const end = new Date(from);
  end.setDate(from.getDate() + 1);
  return [{ metric: "steps", value: 44, start: +from, end: +end }];
};

function appleReady() {
  state.platform = "apple-health";
  localStorage.setItem("copp.health-read-v1.apple-health.account-1", "1");
  saveWellnessConsent("apple-health", state.token, true);
}

describe("Analítica del piloto en la sincronización con Apple Health (AWA-170)", () => {
  it("registra sync_apple_ok una vez al día cuando la sincronización lee y guarda", async () => {
    appleReady();
    state.read.mockImplementation(steps);
    const { result } = setup();
    await waitFor(() => expect(result.current?.lastSync).not.toBeNull());
    expect(record).toHaveBeenCalledExactlyOnceWith({ name: "sync_apple_ok" }, `sync_apple_ok:${today()}`, "account-1");
  });

  it("registra sync_apple_error solo si la sincronización llegó a leer", async () => {
    appleReady();
    state.read.mockRejectedValue(new HealthError("read-failed"));
    const { result } = setup();
    await waitFor(() => expect(result.current?.error).toBe("read-failed"));
    expect(record).toHaveBeenCalledExactlyOnceWith({ name: "sync_apple_error" }, `sync_apple_error:${today()}`, "account-1");
  });

  it("no cuenta «sin datos», falta de disponibilidad ni otras fuentes", async () => {
    appleReady();
    const empty = setup();
    await waitFor(() => expect(empty.result.current?.error).toBe("no-data"));
    empty.unmount();
    state.status.mockResolvedValue({ availability: "unavailable" });
    const unavailable = setup();
    await waitFor(() => expect(unavailable.result.current?.error).toBe("unavailable"));
    unavailable.unmount();
    state.platform = "health-connect";
    state.status.mockResolvedValue({ availability: "available", granted: ["steps"] });
    localStorage.setItem("copp.health-read-v1.health-connect.account-1", "1");
    state.read.mockImplementation(steps);
    const android = setup();
    await waitFor(() => expect(android.result.current?.lastSync).not.toBeNull());
    expect(record).not.toHaveBeenCalled();
  });
});
