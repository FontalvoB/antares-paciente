import { act, cleanup, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginVitaPearl, type LoginVitaPearlHandle } from "../LoginVitaPearl";
import type { PearlEngine } from "../vita-pearl/pearl-engine";

// Vita del acceso sobre un Canvas 2D falso: respaldo, Reducir movimiento y
// reacciones al formulario, sin tocar el comportamiento del formulario.
const motion = vi.hoisted(() => ({ reducedMotion: false }));
vi.mock("../../../hooks/useMotionPrefs", () => ({ useMotionPrefs: () => motion }));
const engines = vi.hoisted(() => [] as PearlEngine[]);
vi.mock("../vita-pearl/pearl-engine", async (load) => {
  const real = await load<typeof import("../vita-pearl/pearl-engine")>();
  return {
    ...real,
    createPearlEngine: (options: Parameters<typeof real.createPearlEngine>[0]) => {
      const engine = real.createPearlEngine(options);
      engines.push(engine);
      return engine;
    },
  };
});

function fakeContext() {
  const gradient = { addColorStop: vi.fn() };
  return new Proxy({} as Record<string, unknown>, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key.startsWith("create")) return () => gradient;
      return () => undefined;
    },
    set(store, key: string, value) { store[key] = value; return true; },
  });
}

const pearlOf = (container: HTMLElement) => container.querySelector<HTMLElement>(".vita-pearl")!;
const live = () => engines[engines.length - 1];

describe("LoginVitaPearl", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    motion.reducedMotion = false;
    engines.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => fakeContext() as never);
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 160, height: 160 } as DOMRect);
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sin Canvas 2D se queda con la Burbuja estática y no celebra", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const ref = createRef<LoginVitaPearlHandle>();
    const { container } = render(<LoginVitaPearl ref={ref} focus={null} busy={false} />);
    expect(container.querySelector("img.auth-burbuja-img")).toBeTruthy();
    expect(container.querySelector("canvas")).toBeNull();
    expect(pearlOf(container).getAttribute("aria-hidden")).toBe("true");
    expect(ref.current!.celebrate()).toBe(0);
  });

  it("con lienzo muestra a Vita con rostro, la saluda al aparecer y celebra el acceso", () => {
    const ref = createRef<LoginVitaPearlHandle>();
    const { container } = render(<LoginVitaPearl ref={ref} focus={null} busy={false} />);
    expect(pearlOf(container).dataset.pearl).toBe("live");
    expect(container.querySelector("img.auth-burbuja-img")).toBeNull();
    // Reposo con rostro (como en Inicio), no la Burbuja sin rostro.
    expect(live().model.ambient).toBe(true);
    expect(live().model.cur.face).toBe(1);
    act(() => { vi.advanceTimersByTime(500); });
    expect(live().model.state).toBe("greet");
    // Con el héroe oculto (teclado abierto) no hay nada que esperar.
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
    expect(ref.current!.celebrate()).toBe(0);
    expect(live().model.state).toBe("greet");
    rects.mockRestore();
    expect(ref.current!.celebrate()).toBeGreaterThan(0);
    expect(live().model.state).toBe("delight");
  });

  it("reacciona al formulario con expresiones existentes y vuelve al reposo", () => {
    const ref = createRef<LoginVitaPearlHandle>();
    const { container, rerender } = render(<LoginVitaPearl ref={ref} focus="email" busy={false} />);
    act(() => ref.current!.typed("email"));
    expect(pearlOf(container).dataset.expression).toBe("listening");
    act(() => { vi.advanceTimersByTime(1300); });
    expect(pearlOf(container).dataset.expression).toBe("rest");
    // La contraseña no se "escucha": Vita aparta la mirada y sigue en reposo.
    rerender(<LoginVitaPearl ref={ref} focus="password" busy={false} />);
    act(() => ref.current!.typed("password"));
    expect(pearlOf(container).dataset.expression).toBe("rest");
    rerender(<LoginVitaPearl ref={ref} focus={null} busy />);
    expect(pearlOf(container).dataset.expression).toBe("thinking");
    act(() => ref.current!.failed());
    rerender(<LoginVitaPearl ref={ref} focus={null} busy={false} />);
    expect(pearlOf(container).dataset.expression).toBe("caring");
    act(() => ref.current!.typed("password"));
    expect(pearlOf(container).dataset.expression).toBe("rest");
  });

  it("con Reducir movimiento pinta un cuadro quieto: sin bucle, saludo ni celebración", () => {
    motion.reducedMotion = true;
    const ref = createRef<LoginVitaPearlHandle>();
    const { container } = render(<LoginVitaPearl ref={ref} focus="email" busy={false} />);
    expect(pearlOf(container).dataset.pearl).toBe("live");
    act(() => { vi.advanceTimersByTime(1000); });
    act(() => ref.current!.typed("email"));
    expect(pearlOf(container).dataset.expression).toBe("rest");
    expect(live().model.state).toBe("rest");
    expect(ref.current!.celebrate()).toBe(0);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });
});
