import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RingProgress } from "../RingProgress";

/**
 * AWA-204, "Anillo kcal y barras de macros": con reduced motion, "valor
 * directo". `useReducedMotion` de framer-motion solo lee la preferencia
 * inicial; el anillo debe atender también el cambio en vivo del sistema.
 */
const listeners = new Set<() => void>();
let reduced = false;

function installMedia() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query === "(prefers-reduced-motion: reduce)" ? reduced : false;
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
}

function switchReducedMotion(next: boolean) {
  reduced = next;
  act(() => listeners.forEach((listener) => listener()));
}

/** framer-motion pinta los MotionValue en el siguiente frame. */
const nextFrame = () =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

const SIZE = 72;
const STROKE = 8;
const C = 2 * Math.PI * ((SIZE - STROKE) / 2);

function dashOffset(container: HTMLElement): number {
  const arc = container.querySelectorAll("circle")[1] as SVGCircleElement;
  // framer-motion escribe el MotionValue como atributo SVG.
  return Number.parseFloat(arc.getAttribute("stroke-dashoffset") ?? "NaN");
}

beforeEach(() => {
  reduced = false;
  listeners.clear();
  installMedia();
});
afterEach(() => vi.unstubAllGlobals());

describe("RingProgress con reduced motion (AWA-204)", () => {
  it("pinta el valor real desde el primer render, sin trazo", () => {
    reduced = true;
    const { container } = render(<RingProgress value={0.6} />);
    expect(dashOffset(container)).toBeCloseTo(C * 0.4, 3);
  });

  it("sin reduced motion arranca vacío y traza", () => {
    const { container } = render(<RingProgress value={0.6} />);
    expect(dashOffset(container)).toBeCloseTo(C, 3);
  });

  it("si el sistema activa reduced motion a mitad del trazo, salta al valor final", async () => {
    const { container } = render(<RingProgress value={0.6} />);
    await nextFrame();
    expect(dashOffset(container)).toBeGreaterThan(C * 0.4 + 1);
    switchReducedMotion(true);
    await nextFrame();
    expect(dashOffset(container)).toBeCloseTo(C * 0.4, 3);
  });

  it("con reduced motion en vivo, un nuevo valor también es directo", async () => {
    const { container, rerender } = render(<RingProgress value={0.2} />);
    switchReducedMotion(true);
    rerender(<RingProgress value={0.9} />);
    await nextFrame();
    expect(dashOffset(container)).toBeCloseTo(C * 0.1, 3);
  });
});
