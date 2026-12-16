import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { motionValue } from "framer-motion";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { VitalsPager } from "../vitals/VitalsPager";

vi.mock("../../../services/haptics", () => ({ haptics: { selection: vi.fn() } }));
const prefs = vi.hoisted(() => ({ reducedMotion: false }));
vi.mock("../../../hooks/useMotionPrefs", () => ({ useMotionPrefs: () => prefs }));

// jsdom no trae PointerEvent: se conserva lo que el gesto lee.
beforeAll(() => {
  window.PointerEvent ??= class extends MouseEvent {
    pointerId: number; isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.isPrimary = init.isPrimary ?? true;
    }
  } as unknown as typeof PointerEvent;
});
afterEach(() => { cleanup(); prefs.reducedMotion = false; });

const WIDTH = 400;
function setup(start = 1) {
  const position = motionValue(start);
  const clicked = vi.fn();
  function Host() {
    const [index, setIndex] = useState(start);
    return <>
      <output>{index}</output>
      <VitalsPager index={index} count={3} position={position} scroller={() => null} stickTop={() => 0}
        onIndex={setIndex} onGrab={() => undefined}>
        {i => <div><button onClick={clicked}>{`panel ${i}`}</button>{i === start && <svg data-no-pager="" data-testid="chart" />}</div>}
      </VitalsPager>
    </>;
  }
  const { container } = render(<Host />);
  Object.defineProperty(container.querySelector(".wv-pager")!, "clientWidth", { value: WIDTH });
  const at = () => screen.getByRole("status").textContent;
  return { position, clicked, at, panel: () => screen.getByRole("button", { name: `panel ${start}` }) };
}

const point = (clientX: number, clientY = 300) => ({ clientX, clientY, pointerId: 1, isPrimary: true, button: 0 });
function drag(target: Element, from: [number, number], to: [number, number], steps = 8, release = true) {
  fireEvent.pointerDown(target, point(...from));
  for (let i = 1; i <= steps; i++) fireEvent.pointerMove(target, point(
    from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps,
  ));
  if (release) fireEvent.pointerUp(target, point(...to));
}

describe("deslizar entre mediciones", () => {
  it("el indicador sigue al dedo antes de soltar y el tab cambia al pasar la mitad", () => {
    const { position, at, panel } = setup();
    drag(panel(), [350, 300], [80, 305], 10, false);
    expect(position.get()).toBeGreaterThan(1.4);
    expect(position.get()).toBeLessThan(2);
    expect(at()).toBe("1");
    fireEvent.pointerUp(panel(), point(80, 305));
    expect(at()).toBe("2");
  });

  it.each([false, true])("cuenta todo lo recorrido aunque lleguen pocos eventos (Reducir movimiento: %s)", reduced => {
    prefs.reducedMotion = reduced;
    const { at, panel } = setup();
    vi.spyOn(Event.prototype, "timeStamp", "get").mockReturnValueOnce(0).mockReturnValue(1000);
    fireEvent.pointerDown(panel(), point(350));
    fireEvent.pointerMove(panel(), point(130));
    fireEvent.pointerUp(panel(), point(130));
    vi.restoreAllMocks();
    expect(at()).toBe("2");
  });

  it.each([[170, "1"], [195, "2"]])("si el dedo se detiene antes de soltar decide la distancia: %i px", (distance, expected) => {
    const { at, panel } = setup();
    let now = 0;
    vi.spyOn(Event.prototype, "timeStamp", "get").mockImplementation(() => now);
    fireEvent.pointerDown(panel(), point(350));
    for (let i = 1; i <= 5; i++) { now += 100; fireEvent.pointerMove(panel(), point(350 - distance * i / 5)); }
    now += 400;
    fireEvent.pointerUp(panel(), point(350 - distance));
    vi.restoreAllMocks();
    expect(at()).toBe(expected);
  });

  it("un gesto vertical es scroll, no un cambio de tab", () => {
    const { position, at, panel } = setup();
    drag(panel(), [300, 500], [200, 200]);
    expect(at()).toBe("1");
    expect(position.get()).toBe(1);
  });

  it("no compite con volver desde el borde ni con recorrer la gráfica", () => {
    const { position, at, panel } = setup();
    drag(panel(), [12, 300], [380, 300]);
    drag(screen.getByTestId("chart"), [350, 300], [40, 300]);
    expect(at()).toBe("1");
    expect(position.get()).toBe(1);
  });

  it("deslizar sobre un botón no lo pulsa; tocarlo después sí", () => {
    const { clicked, panel } = setup(0);
    drag(panel(), [300, 300], [330, 300]);
    fireEvent.click(panel());
    expect(clicked).not.toHaveBeenCalled();
    fireEvent.pointerDown(panel(), point(300));
    fireEvent.pointerUp(panel(), point(300));
    fireEvent.click(panel());
    expect(clicked).toHaveBeenCalledOnce();
  });

  it("en los extremos resiste y no sale de la lista", () => {
    const { position, at, panel } = setup(0);
    drag(panel(), [40, 300], [390, 300], 10, false);
    expect(position.get()).toBeLessThan(0);
    expect(position.get()).toBeGreaterThan(-.5);
    fireEvent.pointerUp(panel(), point(390));
    expect(at()).toBe("0");
  });

  it("con Reducir movimiento el contenido no viaja, pero el gesto funciona", () => {
    prefs.reducedMotion = true;
    const { position, at, panel } = setup();
    drag(panel(), [350, 300], [80, 300], 10, false);
    expect(position.get()).toBe(1);
    act(() => { fireEvent.pointerUp(panel(), point(80)); });
    expect(at()).toBe("2");
    expect(position.get()).toBe(2);
  });
});
