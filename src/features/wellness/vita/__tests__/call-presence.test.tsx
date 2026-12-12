import { act, cleanup, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVitaVoiceEnergy } from "../../../../hooks/useVitaVoiceEnergy";
import {
  publishVitaCallLevel,
  readVitaCallLevel,
  setVitaCallPresence,
  useVitaCallPresence,
} from "../call-presence";

// AWA-216: la llamada minimizada comparte su fase y el nivel ya muestreado con Inicio.
let frames: FrameRequestCallback[] = [];
let now = 0;
const flush = (count = 1) => {
  for (let i = 0; i < count; i++) {
    const pending = frames;
    frames = [];
    now += 40;
    act(() => pending.forEach((cb) => cb(now)));
  }
};

describe("Presencia de la llamada minimizada", () => {
  beforeEach(() => {
    frames = [];
    now = 0;
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { frames.push(cb); return frames.length; }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });
  afterEach(() => {
    cleanup();
    act(() => setVitaCallPresence(null));
    publishVitaCallLevel(0);
    vi.unstubAllGlobals();
  });

  it("entrega un snapshot estable y solo avisa cuando cambia", () => {
    let renders = 0;
    const { result } = renderHook(() => { renders += 1; return useVitaCallPresence(); });
    expect(result.current).toBeNull();
    act(() => setVitaCallPresence({ phase: "listening", muted: false }));
    const first = result.current;
    expect(first).toEqual({ phase: "listening", muted: false });
    const rendered = renders;
    act(() => setVitaCallPresence({ phase: "listening", muted: false }));
    expect(result.current).toBe(first);
    expect(renders).toBe(rendered);
    act(() => setVitaCallPresence({ phase: "speaking", muted: true }));
    expect(result.current).toEqual({ phase: "speaking", muted: true });
    act(() => setVitaCallPresence(null));
    expect(result.current).toBeNull();
  });

  it("el nivel compartido se acota y descarta valores no finitos", () => {
    publishVitaCallLevel(0.4);
    expect(readVitaCallLevel()).toBe(0.4);
    publishVitaCallLevel(3);
    expect(readVitaCallLevel()).toBe(1);
    publishVitaCallLevel(Number.NaN);
    expect(readVitaCallLevel()).toBe(0);
  });

  it("la energía minimizada publica el nivel crudo que ya leyó, sin otro lector", () => {
    const read = vi.fn(() => 0.6);
    const { unmount } = renderHook(() => useVitaVoiceEnergy(useRef(null), true, read, true));
    flush(3);
    expect(read).toHaveBeenCalledTimes(3);
    // Crudo, no la energía suavizada para CSS (0.62 de ataque).
    expect(readVitaCallLevel()).toBe(0.6);
    expect(Number(document.documentElement.style.getPropertyValue("--vita-voice-energy"))).toBeGreaterThan(0);
    unmount();
    expect(readVitaCallLevel()).toBe(0);
  });

  it("no reescribe energía idéntica ni actualiza React durante el silencio", () => {
    const scene = document.createElement("div");
    const paint = vi.spyOn(scene.style, "setProperty");
    const read = vi.fn(() => 0);
    const render = vi.fn(() => useVitaVoiceEnergy({ current: scene }, true, read));
    renderHook(render);
    const initial = render.mock.calls.length;
    flush(60);
    expect(read).toHaveBeenCalledTimes(60);
    expect(paint).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(initial);
  });

  it("a pantalla completa no comparte nada con Inicio", () => {
    const scene = document.createElement("div");
    const read = vi.fn(() => 0.8);
    renderHook(() => useVitaVoiceEnergy({ current: scene as HTMLDivElement }, true, read, false));
    flush(2);
    expect(read).toHaveBeenCalled();
    expect(readVitaCallLevel()).toBe(0);
  });
});
