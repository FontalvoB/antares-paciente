import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPearlModel,
  PEARL_STATES,
  setHeld,
  setReduced,
  settle,
  step,
  type PearlLevels,
  type PearlModel,
} from "../vita-pearl/pearl-model";

// AWA-216 (seguimiento): una Perla más viva sin fingir escucha ni voz.
const FPS = 30;
interface Trace { states: string[]; face: number[]; sy: number[]; tilt: number[]; gazeX: number[]; blinks: number }
const trace = (model: PearlModel, seconds: number, levels?: (t: number) => PearlLevels): Trace => {
  const out: Trace = { states: [], face: [], sy: [], tilt: [], gazeX: [], blinks: 0 };
  let blinking = false;
  for (let i = 0; i < Math.round(seconds * FPS); i++) {
    step(model, 1 / FPS, levels?.(model.t));
    out.states.push(model.state);
    out.face.push(model.cur.face);
    out.sy.push(model.sy);
    out.tilt.push(model.cur.tilt);
    out.gazeX.push(model.cur.gazeX);
    if (model.blinkP >= 0 && !blinking) out.blinks += 1;
    blinking = model.blinkP >= 0;
  }
  return out;
};
const range = (values: number[]) => Math.max(...values) - Math.min(...values);
/** Tramos consecutivos en `peek`: [inicio, fin] en segundos. */
const peeks = (states: string[]) => {
  const spans: [number, number][] = [];
  states.forEach((state, i) => {
    if (state !== "peek") return;
    const prev = spans.at(-1);
    if (prev && prev[1] === i - 1) prev[1] = i;
    else spans.push([i, i]);
  });
  return spans.map(([a, b]) => [a / FPS, b / FPS] as const);
};

describe("Perla Viva: asomo de Inicio", () => {
  beforeEach(() => { vi.spyOn(Math, "random").mockReturnValue(0.5); });
  afterEach(() => { vi.restoreAllMocks(); });

  it("asoma temprano y alterna con respiración sin rostro, cada pocos segundos", () => {
    const model = createPearlModel("rest", false, true);
    const run = trace(model, 20);
    const spans = peeks(run.states);
    expect(spans.length).toBeGreaterThanOrEqual(2);
    expect(spans[0][0]).toBeGreaterThan(1.2);
    expect(spans[0][0]).toBeLessThan(3);
    // Entre asomos hay reposo de varios segundos, y el rostro se va del todo.
    for (let i = 1; i < spans.length; i++) {
      const gap = spans[i][0] - spans[i - 1][1];
      expect(gap).toBeGreaterThan(3.5);
      expect(gap).toBeLessThan(8);
      const between = run.face.slice(Math.round(spans[i - 1][1] * FPS) + 45, Math.round(spans[i][0] * FPS));
      expect(Math.min(...between)).toBeLessThan(0.05);
    }
    // Durante el asomo el rostro se ve y parpadea.
    const [start, end] = spans[0];
    expect(Math.max(...run.face.slice(start * FPS, end * FPS))).toBeGreaterThan(0.6);
    expect(run.blinks).toBeGreaterThanOrEqual(1);
  });

  it("alterna el lado de la mirada entre asomos", () => {
    const model = createPearlModel("rest", false, true);
    const run = trace(model, 14);
    const spans = peeks(run.states);
    const sideOf = ([a, b]: readonly [number, number]) => Math.sign(run.gazeX[Math.round(((a + b) / 2) * FPS)]);
    expect(sideOf(spans[0])).not.toBe(0);
    expect(sideOf(spans[1])).toBe(-sideOf(spans[0]));
  });

  it("asoma con el color y la boca cerrada del reposo: no imita escuchar, hablar ni cuidar", () => {
    expect(PEARL_STATES.peek.pig).toEqual(PEARL_STATES.rest.pig);
    expect(PEARL_STATES.peek.haloC).toEqual(PEARL_STATES.rest.haloC);
    const model = createPearlModel("rest", false, true);
    const states = new Set(trace(model, 20).states);
    expect([...states].sort()).toEqual(["peek", "rest"]);
  });

  it("sin `ambient` (voz), con reduced motion o en una fase real no asoma", () => {
    expect(new Set(trace(createPearlModel("rest"), 12).states)).toEqual(new Set(["rest"]));
    const reduced = createPearlModel("rest", true, true);
    settle(reduced);
    const still = trace(reduced, 12);
    expect(new Set(still.states)).toEqual(new Set(["rest"]));
    expect(Math.max(...still.face)).toBe(0);
    const calling = createPearlModel("rest", false, true);
    setHeld(calling, "listening");
    expect(trace(calling, 12).states).not.toContain("peek");
  });

  it("pasar a reduced motion a mitad de asomo deja de animar", () => {
    const model = createPearlModel("rest", false, true);
    trace(model, 2.6);
    setReduced(model, true);
    const after = trace(model, 10);
    expect(after.states.filter((s) => s === "peek").length).toBeLessThan(3 * FPS);
    expect(after.states.at(-1)).toBe("rest");
    expect(range(after.sy.slice(-FPS))).toBeLessThan(0.001);
  });

  it("presionar o volver de una llamada reinicia la cuenta, sin asomo atrasado", () => {
    const model = createPearlModel("rest", false, true);
    setHeld(model, "speaking");
    trace(model, 30);
    setHeld(model, "rest");
    const run = trace(model, 3.4);
    expect(run.states).not.toContain("peek");
  });
});

describe("Perla Viva: fases de llamada más vivas", () => {
  beforeEach(() => { vi.spyOn(Math, "random").mockReturnValue(0.5); });
  afterEach(() => { vi.restoreAllMocks(); });

  const held = (expression: Parameters<typeof setHeld>[1]) => {
    const model = createPearlModel("rest");
    setHeld(model, expression);
    trace(model, 1.5);
    return model;
  };

  it("escucha en silencio: respira, se mece y parpadea seguido, con la boca cerrada", () => {
    const model = held("listening");
    const run = trace(model, 10, () => ({ input: 0, output: null }));
    expect(Math.min(...run.face)).toBeGreaterThan(0.95);
    expect(range(run.sy)).toBeGreaterThan(0.04);
    expect(range(run.tilt)).toBeGreaterThan(0.08);
    expect(run.blinks).toBeGreaterThanOrEqual(3);
    expect(model.envSpk).toBe(0);
    expect(model.hasOutput).toBe(false);
  });

  it("escuchando, la voz real del paciente lo asienta e inclina hacia ella", () => {
    const silent = held("listening");
    const quiet = trace(silent, 3, () => ({ input: 0, output: null }));
    const voiced = held("listening");
    const loud = trace(voiced, 3, (t) => ({ input: 0.5 + 0.5 * Math.sin(t * 9), output: null }));
    const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    expect(avg(loud.sy)).toBeLessThan(avg(quiet.sy) - 0.01);
    expect(avg(loud.tilt)).toBeGreaterThan(avg(quiet.tilt) + 0.02);
  });

  it("hablando, la voz de Vita lo estira; en silencio no se estira", () => {
    const spoken = held("speaking");
    const talk = trace(spoken, 3, (t) => ({ input: null, output: 0.5 + 0.5 * Math.sin(t * 11) }));
    const pause = held("speaking");
    const still = trace(pause, 3, () => ({ input: null, output: 0 }));
    expect(Math.max(...talk.sy)).toBeGreaterThan(Math.max(...still.sy) + 0.03);
    expect(range(talk.sy)).toBeGreaterThan(range(still.sy));
    expect(pause.envSpk).toBe(0);
  });

  it("pensando y silenciado mantienen el rostro visible, con miradas propias", () => {
    const thinking = held("thinking");
    const t = trace(thinking, 4);
    expect(Math.min(...t.face)).toBeGreaterThan(0.85);
    expect(range(t.tilt)).toBeGreaterThan(0.04);
    const muted = held("muted");
    const m = trace(muted, 4);
    expect(Math.min(...m.face)).toBeGreaterThan(0.8);
    expect(muted.cur.eyeOpen).toBeLessThan(0.5);
  });

  it("con reduced motion cada fase es un rostro quieto y distinto", () => {
    const pose = (expression: Parameters<typeof setHeld>[1]) => {
      const model = createPearlModel(expression, true);
      settle(model);
      trace(model, 2, () => ({ input: 1, output: 1 }));
      return { ...model.cur, sy: model.sy, env: model.env, envSpk: model.envSpk };
    };
    const listening = pose("listening");
    const speaking = pose("speaking");
    const muted = pose("muted");
    expect(listening.face).toBe(1);
    expect(listening.sy).toBe(1);
    expect(listening.env).toBe(0);
    expect(speaking.envSpk).toBe(0);
    expect(listening.tilt).toBeCloseTo(PEARL_STATES.listening.tilt, 5);
    expect(muted.eyeOpen).toBeCloseTo(PEARL_STATES.muted.eyeOpen, 5);
    expect(pose("rest").face).toBe(0);
  });
});
