import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
