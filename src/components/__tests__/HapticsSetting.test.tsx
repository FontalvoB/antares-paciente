import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render as baseRender, screen } from "@testing-library/react";
import { I18nProvider } from "../../i18n/I18nContext";
import type { ReactNode } from "react";

const native = vi.hoisted(() => ({ value: true }));
const selectionChanged = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@capacitor/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@capacitor/core")>()),
  Capacitor: { isNativePlatform: () => native.value, getPlatform: () => (native.value ? "ios" : "web") },
}));
vi.mock("@capacitor/haptics", () => ({
  Haptics: {
    impact: () => Promise.resolve(),
    notification: () => Promise.resolve(),
    selectionStart: () => Promise.resolve(),
    selectionChanged,
    selectionEnd: () => Promise.resolve(),
  },
  ImpactStyle: { Light: "LIGHT" },
  NotificationType: { Success: "SUCCESS", Warning: "WARNING" },
}));
vi.mock("@ionic/react", () => ({
  IonItem: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonIcon: () => null,
  IonLabel: ({ children, id }: { children: ReactNode; id?: string }) => <div id={id}>{children}</div>,
  IonToggle: (props: { inert?: boolean; "aria-hidden"?: boolean }) => (
    <span inert={props.inert} aria-hidden={props["aria-hidden"]} data-testid="ionic-toggle" />
  ),
}));

import { HapticsSetting } from "../HapticsSetting";
import { isHapticsEnabled } from "../../services/haptics";

const render: typeof baseRender = ((ui: Parameters<typeof baseRender>[0]) =>
  baseRender(ui, { wrapper: I18nProvider })) as typeof baseRender;

describe("HapticsSetting (AWA-204)", () => {
  beforeEach(() => {
    localStorage.clear();
    native.value = true;
    selectionChanged.mockClear();
  });

  it("guarda la preferencia y la refleja al momento", () => {
    render(<HapticsSetting />);
    const toggle = screen.getByRole("switch", { name: /Vibración al tocar/ }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(isHapticsEnabled()).toBe(false);
    expect(toggle.checked).toBe(false);
    expect(selectionChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId("ionic-toggle").hasAttribute("inert")).toBe(true);
    fireEvent.click(toggle);
    expect(isHapticsEnabled()).toBe(true);
    expect(selectionChanged).toHaveBeenCalledTimes(1);
  });

  it("no aparece en web, donde no hay háptica", () => {
    native.value = false;
    const { container } = render(<HapticsSetting />);
    expect(container.firstChild).toBeNull();
  });
});

it("mantiene contraste de control en ambos estados y temas", () => {
  const css = readFileSync("src/components/haptics-setting.css", "utf8");
  const tokens = readFileSync("src/theme/variables.css", "utf8");
  function luminance(property: string, theme: number) {
    const name = css.match(new RegExp(property + ":\\s*var\\((--ui-[\\w-]+)\\)"))![1];
    const hex = Array.from(tokens.matchAll(new RegExp(name + ":\\s*#([0-9a-f]{6})", "gi")))[theme][1];
    const [r, g, b] = hex.match(/../g)!.map(pair => {
      const value = parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const theme of [0, 1]) {
    for (const state of ["", "-checked"]) {
      const handle = luminance("--handle-background" + state, theme);
      const track = luminance("--track-background" + state, theme);
      expect((Math.max(handle, track) + 0.05) / (Math.min(handle, track) + 0.05)).toBeGreaterThanOrEqual(3);
    }
  }
});
