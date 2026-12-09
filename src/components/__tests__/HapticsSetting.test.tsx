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
