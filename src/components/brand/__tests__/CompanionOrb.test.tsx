import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setVitaCallPresence } from "../../../features/wellness/vita/call-presence";
import { CompanionOrb, VITA_PROGRESS } from "../CompanionOrb";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", class {
    private callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) { this.callback = callback; }
    observe(target: Element) {
      this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver);
    }
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("celebra una sola vez en el dock, incluso con la tarjeta Ahora a la vista", () => {
  const { container } = render(
    <div className="patient-layout"><CompanionOrb inline /><CompanionOrb /></div>,
  );
  const dock = container.querySelector(".vita-companion-orb:not([data-inline])")!;
  for (const detail of ["exercise", "diet", "emotional", "vitals", "chest"]) {
    fireEvent(dock, new CustomEvent(VITA_PROGRESS, { bubbles: true, detail }));
    expect(dock.getAttribute("data-celebrate")).toBe(detail);
    expect(container.querySelectorAll(".vita-companion-orb i")).toHaveLength(3);
    act(() => { vi.advanceTimersByTime(400); });
    expect(container.querySelector("[data-celebrate]")).toBeNull();
    expect(container.querySelectorAll(".vita-companion-orb i")).toHaveLength(0);
  }
});

it("refleja la fase de la llamada solo en el dock", () => {
  const { container } = render(
    <div className="patient-layout"><CompanionOrb inline /><CompanionOrb /></div>,
  );
  const orb = container.querySelector<HTMLElement>(".vita-companion-orb:not([data-inline]) .vita-pearl")!;
  try {
    for (const phase of ["listening", "thinking", "speaking", "unavailable"] as const) {
      act(() => { setVitaCallPresence({ phase, muted: false }); });
      expect(orb.dataset.expression).toBe(phase === "unavailable" ? "muted" : phase);
      expect(container.querySelector('[data-inline] [data-expression="rest"]')).toBeTruthy();
    }
  } finally {
    act(() => { setVitaCallPresence(null); });
  }
});

it("al pausar quita la reacción y deja de seguir toques", () => {
  const view = (paused: boolean) => (
    <div className="patient-layout"><CompanionOrb paused={paused} /></div>
  );
  const { container, rerender } = render(view(false));
  const orb = container.querySelector(".vita-companion-orb")!;
  fireEvent(orb, new CustomEvent(VITA_PROGRESS, { bubbles: true, detail: "diet" }));
  expect(orb.hasAttribute("data-celebrate")).toBe(true);
  rerender(view(true));
  fireEvent.pointerDown(orb);
  expect(orb.hasAttribute("data-active")).toBe(false);
  expect(orb.hasAttribute("data-celebrate")).toBe(false);
  expect(orb.querySelectorAll("i")).toHaveLength(0);
});
