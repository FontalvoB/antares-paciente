import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ExploreSheet } from "../explore/ExploreSheet";

const prefs = vi.hoisted(() => ({ reducedMotion: false, reducedTransparency: false }));
vi.mock("../../../hooks/useMotionPrefs", () => ({
  useMotionPrefs: () => ({ ...prefs, transition: () => ({}) }),
}));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({ t: (key: string) => key, lang: "es" }),
}));
afterEach(cleanup);

it("actualiza las preferencias en el mismo host de Ionic en ambos sentidos", () => {
  const noop = () => {};
  const props = {
    items: [], usage: {}, isOpen: false, notify: [], onDismiss: noop,
    onInbox: noop, onNotifications: noop, onOpen: noop, onToggleNotify: noop,
    onPanic: noop, onAskVita: noop,
  };
  const { rerender } = render(<ExploreSheet {...props} />);
  const modal = document.querySelector("ion-modal.xp-modal");
  expect(modal).not.toBeNull();
  expect(modal?.getAttribute("data-reduced-transparency")).toBe("false");
  for (const value of [true, false]) {
    prefs.reducedMotion = value;
    prefs.reducedTransparency = value;
    rerender(<ExploreSheet {...props} />);
    expect(document.querySelector("ion-modal.xp-modal")).toBe(modal);
    expect(modal?.getAttribute("data-reduced-motion")).toBe(String(value));
    expect(modal?.getAttribute("data-reduced-transparency")).toBe(String(value));
  }
});
