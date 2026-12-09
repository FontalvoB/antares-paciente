import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parsePasswordResetLink, usePasswordResetLink } from "../password-reset-link";

const bridge = vi.hoisted(() => ({
  start: vi.fn(),
  addListener: vi.fn(),
  remove: vi.fn(),
  native: vi.fn(() => true),
  platform: vi.fn(() => "ios"),
}));
vi.mock("@capacitor/app", () => ({ App: { addListener: bridge.addListener, getLaunchUrl: bridge.start } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: bridge.native, getPlatform: bridge.platform } }));

const origin = "https://www.agenticwellness.ai";
const userId = "3e0e5cc6-21ff-4fd7-8322-7b1afbd99f28";
const token = "synthetic_reset_credential_01";
const fragment = `#userId=${userId}&token=${token}&lang=en`;
const valid = `${origin}/recuperar-cuenta${fragment}`;

describe("password reset universal link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bridge.native.mockReturnValue(true);
    bridge.platform.mockReturnValue("ios");
    bridge.addListener.mockResolvedValue({ remove: bridge.remove });
    bridge.remove.mockResolvedValue(undefined);
    bridge.start.mockResolvedValue(undefined);
  });

  it("accepts only canonical recovery credentials in the fragment", () => {
    expect(parsePasswordResetLink(valid)).toEqual({ language: "en", credentials: { userId, token } });
    expect(parsePasswordResetLink(`https://agenticwellness.ai/recuperar-cuenta${fragment}`)).toEqual(parsePasswordResetLink(valid));
    expect(parsePasswordResetLink(`${origin}/recover-account#userId=${userId}&token=${token}`)?.language).toBe("en");
    expect(parsePasswordResetLink(`${origin}/recuperar-cuenta#userId=${userId}&token=${token}`)?.language).toBeNull();
  });

  it.each([
    "https://agenticwellness.ai:444/recuperar-cuenta",
    "http://www.agenticwellness.ai/recuperar-cuenta",
    "https://www.agenticwellness.ai.example.test/recuperar-cuenta",
    "https://name@www.agenticwellness.ai/recuperar-cuenta",
    `${origin}/activar-membresia`,
    `${origin}/recuperar-cuenta/extra`,
  ])("ignores unrelated or untrusted URL %s", (path) => {
    expect(parsePasswordResetLink(`${path}${fragment}`)).toBeNull();
  });

  it.each([
    `?userId=${userId}&token=${token}`,
    `?source=bad${fragment}`,
    `${fragment}&token=${token}`,
    `${fragment}&lang=en`,
    `${fragment}&other=1`,
    `#userId=00000000-0000-0000-0000-000000000000&token=${token}`,
    `#userId=${userId}&token=short`,
    "",
  ])("returns an invalid-link arrival without credentials for %s", (suffix) => {
    expect(parsePasswordResetLink(`${origin}/recuperar-cuenta${suffix}`)?.credentials).toBeNull();
  });

  it("reads an iOS cold launch and clears its credential without closing the screen", async () => {
    bridge.start.mockResolvedValue({ url: valid });
    const { result, unmount } = renderHook(usePasswordResetLink);
    await waitFor(() => expect(result.current.arrival?.credentials?.token).toBe(token));
    const id = result.current.arrival!.id;
    act(() => result.current.discardCredentials(id));
    expect(result.current.arrival).toEqual({ id, language: "en", credentials: null });
    act(() => result.current.dismiss(id));
    expect(result.current.arrival).toBeNull();
    unmount();
    expect(bridge.remove).toHaveBeenCalledTimes(1);
  });

  it("does not replace a warm arrival with a stale cold launch or clear it by a stale id", async () => {
    let finishLaunch!: (value: { url: string }) => void;
    bridge.start.mockImplementation(() => new Promise((resolve) => { finishLaunch = resolve; }));
    const { result } = renderHook(usePasswordResetLink);
    await waitFor(() => expect(bridge.start).toHaveBeenCalled());
    const notify = bridge.addListener.mock.calls[0][1];
    const next = valid.replace(token, "new_synthetic_reset_credential");
    act(() => notify({ url: next }));
    const id = result.current.arrival!.id;
    await act(async () => finishLaunch({ url: valid }));
    act(() => result.current.dismiss(id - 1));
    expect(result.current.arrival?.credentials?.token).toBe("new_synthetic_reset_credential");
  });

  it("does not observe links in web or Android builds", () => {
    bridge.platform.mockReturnValue("android");
    const first = renderHook(usePasswordResetLink);
    first.unmount();
    bridge.native.mockReturnValue(false);
    renderHook(usePasswordResetLink);
    expect(bridge.addListener).not.toHaveBeenCalled();
  });
});
