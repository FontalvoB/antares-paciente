import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reduced = vi.hoisted(() => ({ value: false as boolean | null }));
vi.mock("framer-motion", async (original) => ({
  ...(await original<typeof import("framer-motion")>()),
  useReducedMotion: () => reduced.value,
}));

import { springs } from "../../design/motion";
import { toReducedVariants, useMotionPrefs, useSystemDarkMode } from "../useMotionPrefs";

const originalMatchMedia = window.matchMedia;
function mockTransparency(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query === "(prefers-reduced-transparency: reduce)" ? matches : reduced.value,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

const full = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { repeat: Infinity } },
};

describe("useMotionPrefs (AWA-204)", () => {
  beforeEach(() => mockTransparency(false));
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    reduced.value = false;
  });

  it("sin reduced motion devuelve los springs y variantes completos", () => {
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current.reducedMotion).toBe(false);
    expect(result.current.transition()).toEqual({ ...springs.default, reduceMotion: false });
    expect(result.current.transition("sheet")).toEqual({ ...springs.sheet, reduceMotion: false });
    expect(result.current.variants(full)).toBe(full);
  });

  it("con reduced motion solo hay fundidos de 150 ms, sin desplazamientos ni bucles", () => {
    reduced.value = true;
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current.transition("playful")).toEqual({ duration: 0.15 });
    expect(result.current.variants(full)).toEqual({
      hidden: { opacity: 0, transition: { duration: 0.15 } },
      visible: { opacity: 1, transition: { duration: 0.15 } },
    });
  });

  it("reduce también las variantes dinámicas", () => {
    const reducedVariants = toReducedVariants({ go: (i: number) => ({ x: i * 10, opacity: 0.5 }) });
    const go = reducedVariants.go as (i: number) => unknown;
    expect(go(3)).toEqual({ opacity: 0.5, transition: { duration: 0.15 } });
  });

  it("sigue el esquema de color del sistema con la vista abierta", () => {
    const scheme = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = vi.fn(() => scheme as unknown as MediaQueryList);
    const { result } = renderHook(useSystemDarkMode);
    expect(window.matchMedia).toHaveBeenCalledWith("(prefers-color-scheme: dark)");
    expect(result.current).toBe(true);
    for (const matches of [false, true]) {
      act(() => {
        scheme.matches = matches;
        scheme.dispatchEvent(new Event("change"));
      });
      expect(result.current).toBe(matches);
    }
  });

  it("refleja prefers-reduced-transparency", () => {
    mockTransparency(true);
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current.reducedTransparency).toBe(true);
  });

  it("sigue los cambios del sistema sin volver a montar el componente", () => {
    const motionQuery = Object.assign(new EventTarget(), { matches: false });
    const transparencyQuery = Object.assign(new EventTarget(), { matches: false });
    window.matchMedia = ((query: string) => query.includes("transparency")
      ? transparencyQuery : motionQuery) as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useMotionPrefs());
    for (const matches of [true, false]) {
      act(() => {
        motionQuery.matches = matches;
        motionQuery.dispatchEvent(new Event("change"));
      });
      expect(result.current.reducedMotion).toBe(matches);
      expect(result.current.transition()).toEqual(matches
        ? { duration: 0.15 }
        : { ...springs.default, reduceMotion: false });
    }
  });

  it("mantiene la opacidad final de cada estado al eliminar fotogramas", () => {
    const variants = toReducedVariants({
      hidden: { opacity: [1, 0, null] },
      visible: { opacity: [null, 1] },
      translucent: { opacity: "0.5" },
    });
    expect(variants.hidden).toMatchObject({ opacity: 0 });
    expect(variants.visible).toMatchObject({ opacity: 1 });
    expect(variants.translucent).toMatchObject({ opacity: "0.5" });
  });
});
