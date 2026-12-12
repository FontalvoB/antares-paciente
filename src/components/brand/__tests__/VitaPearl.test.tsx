import { act, cleanup, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VitaPearl, type VitaPearlHandle } from "../vita-pearl/VitaPearl";
import { createPearlEngine } from "../vita-pearl/pearl-engine";
import { VitaVoiceBubble } from "../VitaVoicePresence";

// AWA-216: Perla Viva sobre un Canvas 2D falso, con rAF y observadores controlados.
const calls = { draws: 0 };
let failDraw = false;

function fakeContext() {
  const gradient = { addColorStop: vi.fn() };
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key === "clearRect") return () => { calls.draws += 1; if (failDraw) throw new Error("draw failed"); };
      if (key.startsWith("create")) return () => gradient;
      return () => undefined;
    },
    set(store, key: string, value) { store[key] = value; return true; },
  });
}

let frames: FrameRequestCallback[] = [];
let now = 0;
const observers: { disconnect: ReturnType<typeof vi.fn>; callback: (entries: { isIntersecting: boolean }[]) => void }[] = [];
const flushFrames = (count = 1) => {
  for (let i = 0; i < count; i++) {
    const pending = frames;
    frames = [];
    now += 34;
    act(() => pending.forEach((cb) => cb(now)));
  }
};

describe("VitaPearl", () => {
  beforeEach(() => {
    calls.draws = 0;
    failDraw = false;
    frames = [];
    now = 0;
    observers.length = 0;
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => fakeContext() as never);
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 200, height: 200 } as DOMRect);
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { frames.push(cb); return frames.length; }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    class Observer {
      disconnect = vi.fn();
      callback: (entries: { isIntersecting: boolean }[]) => void;
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) { this.callback = callback; observers.push(this); }
      observe() {}
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    vi.stubGlobal("ResizeObserver", Observer);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const fallback = <img className="pearl-fallback" src="pearl-home.webp" alt="" />;

  it("el shell pinta solo al cambiar de expresión, sin bucle de JavaScript", () => {
    const view = (expression: "rest" | "listening", reducedMotion = false) =>
      <VitaPearl variant="home" size="dock" expression={expression} reducedMotion={reducedMotion} fallback={fallback} />;
    const { container, rerender } = render(view("rest"));
    expect(container.querySelectorAll("canvas")).toHaveLength(3);
    expect(container.querySelector('[data-pearl="live"]')).toBeTruthy();
    expect(calls.draws).toBe(3);
    flushFrames(60);
    expect(calls.draws).toBe(3);
    rerender(view("listening", true));
    expect(calls.draws).toBe(6);
    expect(container.querySelector("[data-moving]")).toBeNull();
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it("pinta en Canvas y retira el respaldo cuando el lienzo vive", () => {
    const { container } = render(<VitaPearl variant="home" expression="rest" reducedMotion={false} fallback={fallback} />);
    expect(container.querySelector("canvas")).not.toBeNull();
    expect(container.querySelector(".pearl-fallback")).toBeNull();
    expect(container.querySelector(".vita-pearl")?.getAttribute("aria-hidden")).toBe("true");
    expect(calls.draws).toBeGreaterThan(0);
    expect(frames.length).toBe(1);
  });

  it("se queda con el respaldo estático sin Canvas 2D", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const { container } = render(<VitaPearl variant="voice" expression="listening" reducedMotion={false} fallback={fallback} />);
    expect(container.querySelector(".pearl-fallback")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("vuelve al respaldo si getContext lanza", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => { throw new Error("blocked"); });
    const { container } = render(<VitaPearl variant="voice" expression="listening" reducedMotion={false} fallback={fallback} />);
    expect(container.querySelector(".pearl-fallback")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("vuelve al respaldo y apaga el bucle si un cuadro falla", () => {
    const { container } = render(<VitaPearl variant="home" expression="rest" reducedMotion={false} fallback={fallback} />);
    failDraw = true;
    flushFrames();
    expect(container.querySelector(".pearl-fallback")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
    expect(frames).toHaveLength(0);
  });

  it("con reduced motion no hay rAF: un cuadro quieto por cambio de fase", () => {
    const { rerender } = render(<VitaPearl variant="voice" expression="listening" reducedMotion fallback={fallback} />);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    const drawn = calls.draws;
    expect(drawn).toBeGreaterThan(0);
    rerender(<VitaPearl variant="voice" expression="thinking" reducedMotion fallback={fallback} />);
    expect(calls.draws).toBeGreaterThan(drawn);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it("con reduced motion el saludo es un rostro quieto que vuelve solo", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ref = createRef<VitaPearlHandle>();
    render(<VitaPearl ref={ref} variant="home" expression="rest" reducedMotion fallback={fallback} />);
    const before = calls.draws;
    act(() => ref.current!.greet());
    expect(calls.draws).toBe(before + 1);
    act(() => void vi.advanceTimersByTime(2500));
    expect(calls.draws).toBe(before + 2);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("reclama el logro una vez al quedar vivo y nunca con el respaldo", () => {
    const claim = vi.fn(() => true);
    const { rerender } = render(<VitaPearl variant="home" expression="rest" reducedMotion={false}
      claimCelebration={claim} fallback={fallback} />);
    expect(claim).toHaveBeenCalledTimes(1);
    rerender(<VitaPearl variant="home" expression="rest" reducedMotion={false} claimCelebration={claim} fallback={fallback} />);
    expect(claim).toHaveBeenCalledTimes(1);
    cleanup();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const unused = vi.fn(() => true);
    render(<VitaPearl variant="home" expression="rest" reducedMotion={false} claimCelebration={unused} fallback={fallback} />);
    expect(unused).not.toHaveBeenCalled();
  });

  it("con reduced motion el logro es un rostro quieto que vuelve solo", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ref = createRef<VitaPearlHandle>();
    render(<VitaPearl ref={ref} variant="home" expression="rest" reducedMotion fallback={fallback} />);
    const before = calls.draws;
    act(() => ref.current!.celebrate());
    expect(calls.draws).toBe(before + 1);
    act(() => void vi.advanceTimersByTime(3000));
    expect(calls.draws).toBe(before + 2);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("logro: salta con movimiento; con reduced motion sin salto ni aplastamiento", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const canvas = () => document.body.appendChild(document.createElement("canvas"));
    const base = { layout: { radius: 0.3, centerY: 0.48 }, fps: 30, expression: "rest" as const, tone: "light" as const,
      paused: false, readers: () => ({}), onFailure: vi.fn() };
    const lively = createPearlEngine({ ...base, canvas: canvas(), reduced: false });
    lively.celebrate();
    expect(lively.model.state).toBe("delight");
    flushFrames(12);
    expect(lively.model.hop).toBeLessThan(0);
    lively.destroy();
    vi.mocked(requestAnimationFrame).mockClear();

    const still = createPearlEngine({ ...base, canvas: canvas(), reduced: true });
    still.celebrate();
    expect(still.model.state).toBe("delight");
    expect(still.model.cur.mouthSmile).toBeGreaterThan(0.5);
    expect(still.model.hop).toBe(0);
    expect(still.model.sy).toBe(1);
    expect(still.model.motes).toHaveLength(0);
    vi.advanceTimersByTime(3000);
    expect(still.model.state).toBe("rest");
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    still.destroy();
    vi.useRealTimers();
  });

  it("duerme fuera de pantalla, en segundo plano y en pausa", () => {
    const { rerender } = render(<VitaPearl variant="home" expression="rest" reducedMotion={false} fallback={fallback} />);
    flushFrames(2);
    const io = observers[1];
    act(() => io.callback([{ isIntersecting: false }]));
    flushFrames();
    expect(frames).toHaveLength(0);
    act(() => io.callback([{ isIntersecting: true }]));
    expect(frames).toHaveLength(1);

    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    flushFrames();
    expect(frames).toHaveLength(0);
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(frames).toHaveLength(1);

    rerender(<VitaPearl variant="home" expression="rest" reducedMotion={false} paused fallback={fallback} />);
    flushFrames();
    expect(frames).toHaveLength(0);
  });

  it("libera bucle y observadores al desmontar", () => {
    const { unmount } = render(<VitaPearl variant="home" expression="rest" reducedMotion={false} fallback={fallback} />);
    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalled();
    expect(observers.every((observer) => observer.disconnect.mock.calls.length > 0)).toBe(true);
  });

  it("no lee el micrófono silenciado y sí la voz de Vita aunque esté silenciado", () => {
    const input = vi.fn(() => 0.7);
    const output = vi.fn(() => 0.7);
    const { rerender } = render(<VitaVoiceBubble phase="listening" muted readInputLevel={input} readOutputLevel={output} />);
    flushFrames(4);
    expect(input).not.toHaveBeenCalled();
    expect(output).not.toHaveBeenCalled();

    rerender(<VitaVoiceBubble phase="speaking" muted readInputLevel={input} readOutputLevel={output} />);
    flushFrames(4);
    expect(output).toHaveBeenCalled();
    expect(input).not.toHaveBeenCalled();

    rerender(<VitaVoiceBubble phase="listening" readInputLevel={input} readOutputLevel={output} />);
    flushFrames(4);
    expect(input).toHaveBeenCalled();
  });

  it("no reinicia el bucle cuando el contenedor cambia de lector", () => {
    const { rerender } = render(<VitaVoiceBubble phase="speaking" readOutputLevel={() => 0.4} />);
    const engines = observers.length;
    rerender(<VitaVoiceBubble phase="speaking" readOutputLevel={() => 0.5} />);
    rerender(<VitaVoiceBubble phase="speaking" readOutputLevel={() => 0.6} />);
    expect(observers.length).toBe(engines);
  });

  it("reclama el saludo una sola vez por llamada y no sin lienzo", () => {
    let greeted = false;
    const claim = vi.fn(() => { if (greeted) return false; greeted = true; return true; });
    const first = render(<VitaVoiceBubble phase="connecting" claimGreeting={claim} />);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim).toHaveReturnedWith(true);
    first.unmount();
    render(<VitaVoiceBubble phase="listening" claimGreeting={claim} />);
    expect(claim).toHaveBeenCalledTimes(2);
    expect(claim).toHaveLastReturnedWith(false);
    cleanup();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const unused = vi.fn(() => true);
    render(<VitaVoiceBubble phase="connecting" claimGreeting={unused} />);
    expect(unused).not.toHaveBeenCalled();
  });

  it("Inicio en reposo asoma solo sin leer voz, y lo expone para QA", () => {
    const input = vi.fn(() => 0.9);
    const output = vi.fn(() => 0.9);
    const { container } = render(<VitaPearl variant="home" expression="rest" ambient reducedMotion={false}
      readInputLevel={input} readOutputLevel={output} fallback={fallback} />);
    expect(container.querySelector(".vita-pearl")?.getAttribute("data-expression")).toBe("rest");
    // ~4 s de cuadros: incluye el primer asomo.
    flushFrames(120);
    expect(input).not.toHaveBeenCalled();
    expect(output).not.toHaveBeenCalled();
  });

  it("activar reduced motion a mitad de un asomo conserva la cara quieta en Inicio", () => {
    const canvas = document.createElement("canvas");
    const engine = createPearlEngine({
      canvas, layout: { radius: 0.3, centerY: 0.48 }, fps: 30, expression: "rest", reduced: false,
      tone: "light", paused: false, ambient: true, readers: () => ({}), onFailure: vi.fn(),
    });
    for (let i = 0; i < 200 && engine.model.state !== "peek"; i++) flushFrames();
    expect(engine.model.state).toBe("peek");
    flushFrames(15);
    expect(engine.model.cur.face).toBeGreaterThan(0.3);
    act(() => engine.update({ reduced: true }));
    expect(engine.model.state).toBe("rest");
    expect(engine.model.cur.face).toBe(1);
    expect(cancelAnimationFrame).toHaveBeenCalled();
    flushFrames();
    expect(frames).toHaveLength(0);
    expect(engine.model.state).toBe("rest");
    engine.destroy();
  });

  it("con reduced motion Inicio no asoma ni programa cuadros", () => {
    render(<VitaPearl variant="home" expression="rest" ambient reducedMotion fallback={fallback} />);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect(frames).toHaveLength(0);
  });

  it("la píldora compacta queda estática, sin lienzo", () => {
    const { container } = render(<VitaVoiceBubble compact phase="speaking" readOutputLevel={() => 1} />);
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector(".vc-burbuja-body img")).not.toBeNull();
  });
});
