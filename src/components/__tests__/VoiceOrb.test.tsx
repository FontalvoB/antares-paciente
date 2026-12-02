import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceOrb } from "../VoiceOrb";

// Orbe perla-iris de la llamada: fases, volumen por turno y ciclo de vida.
describe("VoiceOrb perla-iris: fases, volumen y ciclo de vida", () => {
  const frames = new Map<number, FrameRequestCallback>();
  let media: MediaQueryList;
  const orb = (container: HTMLElement) =>
    container.querySelector<HTMLElement>(".perla-orb");
  const flush = () =>
    act(() => {
      const pending = [...frames.entries()];
      frames.clear();
      pending.forEach(([, cb]) => cb(0));
    });

  beforeEach(() => {
    frames.clear();
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.set(++id, cb);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
    media = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList;
    vi.stubGlobal("matchMedia", () => media);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("mapea cada fase a un estado visible de la orbe", () => {
    const { container, rerender } = render(
      <VoiceOrb active phase="connecting" />,
    );
    expect(orb(container)?.classList.contains("is-connecting")).toBe(true);
    for (const phase of [
      "listening",
      "thinking",
      "speaking",
      "muted",
    ] as const) {
      rerender(<VoiceOrb active phase={phase} />);
      expect(orb(container)?.classList.contains(`is-${phase}`)).toBe(true);
    }
    rerender(<VoiceOrb active phase="unavailable" />);
    expect(orb(container)?.classList.contains("is-muted")).toBe(true);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("lee solo el volumen del lado que tiene el turno", () => {
    const input = vi.fn(() => 0.4);
    const output = vi.fn(() => 0.7);
    const { container, rerender } = render(
      <VoiceOrb
        active
        phase="listening"
        getInputVolume={input}
        getOutputVolume={output}
      />,
    );
    flush();
    expect(input).toHaveBeenCalled();
    expect(output).not.toHaveBeenCalled();
    expect(
      Number(orb(container)?.style.getPropertyValue("--perla-level")),
    ).toBeGreaterThan(0);
    input.mockClear();
    rerender(
      <VoiceOrb
        active
        phase="speaking"
        getInputVolume={input}
        getOutputVolume={output}
      />,
    );
    flush();
    expect(output).toHaveBeenCalled();
    expect(input).not.toHaveBeenCalled();
  });

  it("normaliza NaN y errores de sesión terminada", () => {
    const { container, rerender } = render(
      <VoiceOrb active phase="speaking" getOutputVolume={() => NaN} />,
    );
    flush();
    expect(orb(container)?.style.getPropertyValue("--perla-level")).toBe(
      "0.000",
    );
    rerender(
      <VoiceOrb
        active
        phase="speaking"
        getOutputVolume={() => {
          throw Error();
        }}
      />,
    );
    flush();
    expect(orb(container)?.style.getPropertyValue("--perla-level")).toBe(
      "0.000",
    );
  });

  it("cierra sin frames pendientes y reabre", () => {
    const { container, rerender } = render(
      <VoiceOrb active phase="listening" />,
    );
    expect(frames.size).toBe(1);
    rerender(<VoiceOrb active={false} phase="listening" />);
    expect(orb(container)).toBeNull();
    expect(frames.size).toBe(0);
    rerender(<VoiceOrb active phase="listening" />);
    expect(orb(container)).not.toBeNull();
  });

  it("con movimiento reducido no lee audio ni carga capas animadas", () => {
    Object.defineProperty(media, "matches", { value: true });
    const input = vi.fn(() => 0.5);
    const { container } = render(
      <VoiceOrb active phase="listening" getInputVolume={input} />,
    );
    expect(frames.size).toBe(0);
    expect(input).not.toHaveBeenCalled();
    expect(container.querySelector(".perla-layers")).toBeNull();
    expect(orb(container)?.dataset.motion).toBe("reduced");
  });
});
