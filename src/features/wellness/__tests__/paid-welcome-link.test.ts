import { beforeEach, describe, expect, it, vi } from "vitest";
import { parsePaidWelcomeLink } from "../activation/paid-welcome-link";

const native = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => true),
  getPlatform: vi.fn(() => "ios"),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: native }));
vi.mock("@capacitor/app", () => ({ App: {} }));

const apex = "https://agenticwellness.ai";
const www = "https://www.agenticwellness.ai";
const paymentId = "3e0e5cc6-21ff-4fd7-8322-7b1afbd99f28";
const token = "synthetic_welcome_credential";
const path = `/activate-membership#paymentId=${paymentId}&token=${token}`;

describe("paid welcome with shared iOS domain association", () => {
  beforeEach(() => {
    native.isNativePlatform.mockReturnValue(true);
    native.getPlatform.mockReturnValue("ios");
  });

  it("keeps the canonical URL working and handles the www alias on iOS", () => {
    const expected = { language: "en", invitation: { paymentId, token } };
    expect(parsePaidWelcomeLink(apex + path, apex)).toEqual(expected);
    expect(parsePaidWelcomeLink(www + path, apex)).toEqual(expected);
  });

  it("does not accept an untrusted host or change a configured test origin", () => {
    expect(parsePaidWelcomeLink(www + ".example.test" + path, apex)).toBeNull();
    expect(parsePaidWelcomeLink(www + path, "http://localhost:8080")).toBeNull();
    expect(parsePaidWelcomeLink(www + path, null)).toBeNull();
  });

  it("does not extend aliases on Android or web", () => {
    native.getPlatform.mockReturnValue("android");
    expect(parsePaidWelcomeLink(www + path, apex)).toBeNull();
    native.isNativePlatform.mockReturnValue(false);
    expect(parsePaidWelcomeLink(www + path, apex)).toBeNull();
  });
});
