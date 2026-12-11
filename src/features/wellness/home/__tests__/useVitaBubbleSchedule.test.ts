import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUBBLE_TIMING as timing, useVitaBubbleSchedule } from "../useVitaBubbleSchedule";

let seq = 0;
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const setup = (overrides: Partial<Parameters<typeof useVitaBubbleSchedule>[0]> = {}) => {
  const props = { contentKey: `tip:${++seq}`, persistent: false, blocked: false, inView: true, visibleMs: timing.visibleMs, ...overrides };
  return { ...renderHook(useVitaBubbleSchedule, { initialProps: props }), props };
};

describe("useVitaBubbleSchedule", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it("espera 1200 ms y muestra el tip durante 7 s", () => {
    const { result } = setup();
    advance(1199);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current).toMatchObject({ visible: true, firstAppearance: true });
    advance(6999);
    expect(result.current.visible).toBe(true);
    advance(1);
    expect(result.current.visible).toBe(false);
  });

  it("pausa el tip y reanuda con al menos 2500 ms", () => {
    const { result } = setup();
    advance(1200 + 6800);
    act(() => result.current.hold(true));
    advance(40_000);
    expect(result.current.visible).toBe(true);
    act(() => result.current.hold(false));
    advance(2499);
    expect(result.current.visible).toBe(true);
    advance(1);
    expect(result.current.visible).toBe(false);
  });

  it("oculta al bloquear o salir del scroll; la llamada persiste aun bloqueada", () => {
    const { result, rerender, props } = setup();
    advance(1200);
    expect(result.current.visible).toBe(true);
    rerender({ ...props, blocked: true });
    expect(result.current.visible).toBe(false);
    rerender({ ...props, persistent: true, blocked: true, inView: false });
    expect(result.current.visible).toBe(true);
    rerender({ ...props, inView: false });
    advance(timing.repeatMs);
    expect(result.current.visible).toBe(false);
    rerender(props);
    advance(1199);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current.visible).toBe(true);
  });

  it("repite cinco minutos después de la aparición, hasta tres veces y sin reanunciar", () => {
    const { result } = setup();
    advance(1200);
    expect(result.current.firstAppearance).toBe(true);
    for (let i = 0; i < 2; i++) {
      advance(timing.visibleMs);
      expect(result.current.visible).toBe(false);
      advance(timing.repeatMs - timing.visibleMs);
      expect(result.current).toMatchObject({ visible: true, firstAppearance: false });
    }
    advance(timing.visibleMs);
    expect(result.current.visible).toBe(false);
    advance(timing.repeatMs * 2);
    expect(result.current.visible).toBe(false);
  });

  it("a un tip nuevo le da 800 ms y nunca muestra contenido vacío", () => {
    const { result, rerender, props } = setup();
    advance(1200);
    expect(result.current.visible).toBe(true);
    rerender({ ...props, contentKey: `${props.contentKey}:new` });
    advance(799);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current.visible).toBe(true);
    rerender({ ...props, contentKey: null });
    advance(timing.repeatMs);
    expect(result.current.visible).toBe(false);
  });

  it("cuando se oculta la pestaña limpia los timers y respeta el intervalo al volver", () => {
    const hidden = vi.mocked(Object.getOwnPropertyDescriptor(document, "hidden")!.get!);
    const { result } = setup();
    advance(1200);
    act(() => { hidden.mockReturnValue(true); document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current.visible).toBe(false);
    advance(60_000);
    act(() => { hidden.mockReturnValue(false); document.dispatchEvent(new Event("visibilitychange")); });
    advance(239_999);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current.visible).toBe(true);
  });

  it("oculta una sugerencia descartada y notifica el vencimiento de la intro", () => {
    const tip = setup();
    advance(1200);
    act(() => tip.result.current.hide());
    expect(tip.result.current.visible).toBe(false);
    advance(timing.repeatMs);
    expect(tip.result.current.visible).toBe(false);
    const expire = vi.fn();
    const intro = setup({ contentKey: "intro", visibleMs: timing.introVisibleMs, onExpire: expire });
    advance(1200 + 8999);
    expect(intro.result.current.visible).toBe(true);
    advance(1);
    expect(intro.result.current.visible).toBe(false);
    expect(expire).toHaveBeenCalledOnce();
  });
});
