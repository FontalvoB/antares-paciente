import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ value: true }));
const calls = vi.hoisted(() => [] as string[]);

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.value },
}));
vi.mock("@capacitor/haptics", () => {
  const record = (name: string) => (arg?: unknown) => {
    calls.push(arg === undefined ? name : `${name}:${JSON.stringify(arg)}`);
    return Promise.resolve();
  };
  return {
    Haptics: {
      impact: record("impact"),
      notification: record("notification"),
      selectionStart: record("selectionStart"),
      selectionChanged: record("selectionChanged"),
      selectionEnd: record("selectionEnd"),
    },
    ImpactStyle: { Light: "LIGHT" },
    NotificationType: { Success: "SUCCESS", Warning: "WARNING" },
  };
});

import { isHapticsEnabled, light, selection, setHapticsEnabled, success, warning } from "../haptics";

describe("haptics (AWA-204)", () => {
  beforeEach(() => {
    calls.length = 0;
    native.value = true;
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  it("dispara de forma síncrona el patrón de cada tipo en nativo", () => {
    selection();
    light();
    success();
    warning();
    expect(calls).toEqual([
      "selectionStart",
      "selectionChanged",
      "selectionEnd",
      'impact:{"style":"LIGHT"}',
      'notification:{"type":"SUCCESS"}',
      'notification:{"type":"WARNING"}',
    ]);
  });

  it("no hace nada en web", () => {
    native.value = false;
    selection();
    light();
    success();
    warning();
    expect(calls).toEqual([]);
  });

  it("respeta la preferencia del usuario (activa por defecto)", () => {
    expect(isHapticsEnabled()).toBe(true);
    setHapticsEnabled(false);
    expect(isHapticsEnabled()).toBe(false);
    light();
    selection();
    expect(calls).toEqual([]);
    setHapticsEnabled(true);
    light();
    expect(calls).toEqual(['impact:{"style":"LIGHT"}']);
  });
});
