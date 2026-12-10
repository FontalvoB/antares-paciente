import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  celebrate,
  createPearlModel,
  dropOneShot,
  greet,
  press,
  release,
  setHeld,
  setReduced,
  settle,
  step,
  type PearlLevels,
  type PearlModel,
} from "../vita-pearl/pearl-model";

// AWA-216: comprobaciones del prototipo aprobado, portadas al modelo puro.
const run = (model: PearlModel, seconds: number, levels?: PearlLevels) => {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) step(model, 1 / 60, levels);
};

describe("Perla Viva: modelo", () => {
  beforeEach(() => { vi.spyOn(Math, "random").mockReturnValue(0.5); });
  afterEach(() => { vi.restoreAllMocks(); });

  it("reposa sin rostro y respira anclada al suelo", () => {
    const model = createPearlModel("rest");
    run(model, 2);
    expect(model.cur.face).toBeLessThan(0.02);
    expect(model.hop).toBe(0);
    let min = 2, max = 0;
    for (let i = 0; i < 360; i++) { step(model, 1 / 60); min = Math.min(min, model.sy); max = Math.max(max, model.sy); }
    expect(max - min).toBeGreaterThan(0.01);
  });

  it("escuchando muestra el rostro", () => {
    const model = createPearlModel("rest");
    setHeld(model, "listening");
    run(model, 1.5);
    expect(model.cur.face).toBeGreaterThan(0.95);
  });

  it("el saludo salta, aplasta y vuelve al estado sostenido", () => {
    const model = createPearlModel("rest");
    setHeld(model, "listening");
    run(model, 1);
    greet(model);
    let hop = 0, squash = 0;
    for (let i = 0; i < 36; i++) { step(model, 1 / 60); hop = Math.min(hop, model.hop); squash = Math.max(squash, Math.abs(model.sy - 1)); }
    expect(hop).toBeLessThan(-0.05);
    expect(squash).toBeGreaterThan(0.06);
    run(model, 2);
    expect(model.state).toBe("listening");
  });

  it("una fase real corta el saludo", () => {
    const model = createPearlModel("connecting");
    greet(model);
    run(model, 0.3);
    setHeld(model, "speaking");
    expect(model.state).toBe("speaking");
  });

  it("descarta el saludo que ocurrió sin verse", () => {
    const model = createPearlModel("rest");
    greet(model);
    press(model);
    dropOneShot(model);
    expect(model.state).toBe("rest");
    expect(model.pressed).toBe(false);
  });

  it("el logro reutilizable salta y vuelve al estado sostenido", () => {
    const model = createPearlModel("rest");
    setHeld(model, "caring");
    celebrate(model);
    let peak = 0;
    for (let i = 0; i < 60; i++) { step(model, 1 / 60); peak = Math.min(peak, model.hop); }
    expect(peak).toBeLessThan(-0.05);
    run(model, 3);
    expect(model.state).toBe("caring");
  });

  it("presionar aplasta y soltar rebota", () => {
    const model = createPearlModel("rest");
    run(model, 1);
    press(model);
    run(model, 0.4);
    expect(model.sy).toBeLessThan(0.9);
    release(model, true);
    let max = 0;
    for (let i = 0; i < 30; i++) { step(model, 1 / 60); max = Math.max(max, model.sy); }
    expect(max).toBeGreaterThan(1.02);
  });

  it("solo la voz real mueve la boca y el borde", () => {
    const silent = createPearlModel("speaking");
    run(silent, 1, { input: null, output: null });
    expect(silent.envSpk).toBe(0);
    expect(silent.hasOutput).toBe(false);

    const speaking = createPearlModel("speaking");
    run(speaking, 0.5, { input: null, output: 0.8 });
    expect(speaking.envSpk).toBeGreaterThan(0.6);

    const listening = createPearlModel("listening");
    run(listening, 0.5, { input: 0.9, output: 0.9 });
    expect(listening.env).toBeGreaterThan(0.6);
    expect(listening.envSpk).toBe(0);
    expect(listening.rings.length).toBeGreaterThan(0);
  });

  it("sanea niveles no finitos o fuera de rango", () => {
    const model = createPearlModel("speaking");
    run(model, 0.5, { input: null, output: Number.NaN });
    expect(model.envSpk).toBe(0);
    run(model, 0.5, { input: null, output: 40 });
    expect(model.envSpk).toBeLessThanOrEqual(1);
  });

  it("con reduced motion no hay salto, partículas, remolino ni audio", () => {
    const model = createPearlModel("rest", true);
    setReduced(model, true);
    celebrate(model);
    run(model, 0.6);
    expect(model.hop).toBe(0);
    expect(model.hopV).toBe(0);
    expect(model.motes).toHaveLength(0);
    const noise = model.noiseT;
    run(model, 1);
    expect(model.noiseT).toBe(noise);
    expect(model.cur.face).toBeGreaterThan(0.9);
    setHeld(model, "listening");
    run(model, 1, { input: 1, output: 1 });
    expect(model.env).toBe(0);
    expect(model.rings).toHaveLength(0);
  });

  it("settle deja expresiones quietas distintas por fase", () => {
    const pose = (expression: Parameters<typeof createPearlModel>[0]) => {
      const model = createPearlModel(expression, true);
      settle(model);
      return { ...model.cur };
    };
    expect(pose("rest").face).toBe(0);
    expect(pose("connecting").face).toBe(0);
    expect(pose("listening").face).toBe(1);
    expect(pose("thinking").gazeY).toBeLessThan(-0.3);
    expect(pose("muted").eyeOpen).toBeLessThan(0.5);
    expect(pose("speaking").eyeOpen).toBeGreaterThan(0.9);
  });
});
