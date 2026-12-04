import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PerlaOrb } from "../PerlaOrb";
import type { PerlaState } from "../PerlaOrb";

// Personalidad de la orbe: guiño de un ojo, parpadeos y modo sereno.
describe("PerlaOrb: guiño y parpadeo", () => {
  let reduced = false;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    reduced = false;
    vi.stubGlobal("matchMedia", () => ({
      matches: reduced,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const mount = (props: { state?: PerlaState; calm?: boolean } = {}) => {
    const view = render(<PerlaOrb size="md" expressive {...props} />);
    view.container
      .querySelectorAll(".perla-layers img")
      .forEach((img) => fireEvent.load(img));
    return view.container.querySelector<HTMLElement>(".perla-orb")!;
  };
  const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it("parpadea con cadencia constante", () => {
    vi.mocked(Math.random).mockReturnValue(0.5);
    const orb = mount();
    expect(orb.querySelector(".perla-layers")?.hasAttribute("data-ready")).toBe(
      true,
    );
    expect(orb.hasAttribute("data-wink")).toBe(false);

    advance(3200);
    expect(orb.getAttribute("data-eyes")).toBe("half");
    advance(60);
    expect(orb.getAttribute("data-eyes")).toBe("closed");
    advance(110);
    expect(orb.hasAttribute("data-eyes")).toBe(false);
  });

  it("hace un guiño sin dejar de parpadear", () => {
    vi.mocked(Math.random).mockReturnValue(0.2);
    const orb = mount();
    advance(5100);
    expect(orb.hasAttribute("data-wink")).toBe(true);
    advance(150);
    expect(orb.getAttribute("data-eyes")).toBe("wink");
    advance(800);
    expect(orb.hasAttribute("data-wink")).toBe(false);
    expect(orb.hasAttribute("data-eyes")).toBe(false);
  });

  it("alterna gestos sin bloquear el parpadeo", () => {
    vi.mocked(Math.random).mockReturnValue(0.99);
    const orb = mount();
    advance(8655);
    expect(orb.dataset.gesture).toBe("glance");
    advance(1500);
    expect(orb.dataset.gesture).toBeUndefined();
    expect(orb.hasAttribute("data-wink")).toBe(false);
  });

  it("fuera de reposo o en modo sereno parpadea sin guiñar", () => {
    for (const props of [{ state: "listening" as const }, { calm: true }]) {
      const orb = mount(props);
      if (props.calm) expect(orb.classList.contains("is-calm")).toBe(true);
      for (let t = 0; t < 12000; t += 20) {
        advance(20);
        expect(orb.hasAttribute("data-wink")).toBe(false);
      }
      cleanup();
    }
  });

  it("con movimiento reducido no carga capas ni gestos", () => {
    reduced = true;
    const { container } = render(<PerlaOrb size="md" expressive />);
    const orb = container.querySelector<HTMLElement>(".perla-orb")!;
    expect(orb.dataset.motion).toBe("reduced");
    expect(container.querySelector(".perla-layers")).toBeNull();
    advance(10000);
    expect(orb.hasAttribute("data-eyes")).toBe(false);
    expect(orb.hasAttribute("data-wink")).toBe(false);
  });
});
