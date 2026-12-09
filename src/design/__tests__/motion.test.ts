import { describe, expect, it } from "vitest";
import {
  durations,
  pearlBreathKeyframes,
  pearlBreathTransition,
  easeEnter,
  easeEnterCss,
  reducedFadeTransition,
  scales,
  seconds,
  sheetReducedFadeTransition,
  springs,
  strokeTransition,
} from "../motion";

describe("motion tokens (AWA-204)", () => {
  it("convierte los springs Apple con bounce = 1 - damping y duration = response", () => {
    expect(springs.default).toEqual({ type: "spring", bounce: 0, duration: 0.35 });
    expect(springs.momentum).toEqual({ type: "spring", bounce: 0.2, duration: 0.35 });
    expect(springs.sheet).toEqual({ type: "spring", bounce: 0.1, duration: 0.35 });
    expect(springs.playful).toEqual({ type: "spring", bounce: 0.3, duration: 0.3 });
  });

  it("expone las duraciones y el easing de entrada del spec", () => {
    expect(durations).toEqual({ fast: 150, base: 240, slow: 400 });
    expect(seconds("base")).toBe(0.24);
    expect(easeEnter).toEqual([0.16, 1, 0.3, 1]);
    expect(easeEnterCss).toBe("cubic-bezier(.16,1,.3,1)");
  });

  it("el fundido de reduced motion dura 150 ms", () => {
    expect(reducedFadeTransition).toEqual({ duration: 0.15 });
  });

  it("expone las filas concretas del spec: trazo 600 ms, sheet reducido 200 ms y cara 1.08", () => {
    expect(strokeTransition).toEqual({ duration: 0.6, ease: [0.16, 1, 0.3, 1] });
    expect(sheetReducedFadeTransition).toEqual({ duration: 0.2 });
    expect(scales.moodFace).toBe(1.08);
  });

  it("Orbe Perla en reposo: 1 → 1.02 → 1 en un ciclo completo de 6,4 s, en bucle", () => {
    expect(pearlBreathKeyframes).toEqual([1, 1.02, 1]);
    expect(Math.max(...pearlBreathKeyframes)).toBe(scales.pearlBreath);
    expect(pearlBreathTransition).toMatchObject({ duration: 6.4, times: [0, 0.5, 1], repeat: Infinity });
  });
});
