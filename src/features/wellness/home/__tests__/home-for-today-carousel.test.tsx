/**
 * AWA-215: "Para ahora" fijo arriba como carrusel compacto de los accesos
 * disponibles de Explorar (avance continuo, foco estable).
 * La integración con Inicio (umbral y destinos de Comida/Ejercicio) está en
 * wellness/__tests__/home-shortcuts-community.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import type { ComponentProps } from "react";
import { HomeForToday, HomeForTodayCompact } from "../HomeForToday";
import type { Capability } from "../../explore/capabilities";

vi.mock("@ionic/react", () => ({
  IonButton: ({ fill, ...props }: ComponentProps<"button"> & { fill?: string }) =>
    <button type="button" data-fill={fill} {...props} />,
  useIonAlert: () => [vi.fn()],
}));

vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" }) };
});

const onOpen = vi.fn<(capability: Capability) => void>();
const onHydration = vi.fn();
const onSeeAll = vi.fn();

function Home({ pinned }: { pinned: boolean }) {
  return (
    <MotionConfig skipAnimations>
      <HomeForTodayCompact pinned={pinned} onOpen={onOpen} onHydration={onHydration} />
      <HomeForToday
        notify={[]}
        exerciseMinutes={null}
        onOpen={onOpen}
        onHydration={onHydration}
        onToggleNotify={vi.fn()}
        onSeeAll={onSeeAll}
      />
    </MotionConfig>
  );
}

const carousel = () => screen.queryByRole("navigation", { name: "Atajos directos" });
const tiles = () => [...carousel()!.querySelectorAll<HTMLElement>("[data-for-today-compact]")];
const tile = (id: string) => carousel()!.querySelector<HTMLElement>(`[data-for-today-compact='${id}']`)!;
const track = () => carousel()!.querySelector<HTMLElement>(".hm2-carousel-track")!;
const CYCLE = 8 * 64;

/** happy-dom no maqueta: asigna el ancho de cada secuencia y controla los frames. */
function mockAnimation() {
  const requests = new Map<number, FrameRequestCallback>();
  let time = 0;
  let id = 0;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    requests.set(++id, callback);
    return id;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((frame) => { requests.delete(frame); });
  const step = (frames = 20) => act(() => {
    for (let index = 0; index < frames; index++) {
      time += 16;
      const current = [...requests.values()];
      requests.clear();
      for (const callback of current) callback(time);
    }
  });
  const layOut = (width = 320) => {
    const element = track();
    Object.defineProperty(element, "scrollWidth", { configurable: true, get: () => element.children.length * 64 - 4 });
    Object.defineProperty(element, "clientWidth", { configurable: true, value: width });
    for (const [index, child] of Array.from(element.children).entries()) {
      child.getBoundingClientRect = () => ({ left: index * 64 }) as DOMRect;
    }
    act(() => { window.dispatchEvent(new Event("resize")); });
    return element;
  };
  return { layOut, step };
}

function reducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  cleanup();
  reducedMotion(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Carrusel compacto de Para ahora (AWA-215)", () => {
  it("sin fijar no se muestra", () => {
    render(<Home pinned={false} />);
    expect(carousel()).toBeNull();
  });

  it("muestra una vez cada acceso disponible de Explorar, con su nombre corto y arte, y SOS al final", () => {
    render(<Home pinned />);
    const ids = tiles().map((item) => item.dataset.forTodayCompact);
    expect(ids).toEqual(["nutrition", "exercise", "goal", "medications", "plan", "protocol", "close-day", "sos"]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(tiles().map((item) => item.textContent)).toEqual(
      ["Nutrición", "Ejercicio", "Metas", "Medicación", "Programa", "Protocolo", "Cierre", "SOS"],
    );
    // Sin los módulos que no se pidieron ni el duplicado de Agua/Comida.
    for (const label of ["Vitales", "Tests", "Progreso", "Agua", "Comida", "Dormir"])
      expect(within(carousel()!).queryByText(label)).toBeNull();
    // Arte del registro, decorativo; ningún cuadro sale del orden de foco.
    expect(tiles().every((item) => item.querySelector(".xp-art[aria-hidden='true'] img"))).toBe(true);
    expect(within(carousel()!).getAllByRole("button")).toHaveLength(8);
    expect(carousel()!.querySelector("[aria-hidden='true'] [data-for-today-compact]")).toBeNull();
    expect(tile("sos").className).toContain("is-sos");
  });

  it("cada cuadro abre su módulo real al pulsarlo; SOS solo al pulsarlo, con su flujo de emergencia", () => {
    render(<Home pinned />);
    act(() => tile("sos").focus());
    expect(onOpen).not.toHaveBeenCalled();
    for (const item of tiles()) fireEvent.click(item);
    const opened = onOpen.mock.calls.map(([capability]) => capability);
    expect(opened.map((capability) => capability.id)).toEqual(tiles().map((item) => item.dataset.forTodayCompact));
    expect(opened.every((capability) => capability.status === "available")).toBe(true);
    expect(opened.at(-1)).toMatchObject({ id: "sos", target: { flow: "panic" } });
    expect(opened.find((capability) => capability.id === "protocol")).toMatchObject({ target: { screen: "protocol" } });
    expect(onHydration).not.toHaveBeenCalled();
  });

  it("se desliza por píxeles entre cuadros y enlaza el final sin enfocar ni abrir nada", () => {
    const { layOut, step } = mockAnimation();
    render(<Home pinned />);
    const element = layOut();
    const focused = document.activeElement;

    step();
    expect(element.scrollLeft).toBeGreaterThan(0);
    expect(element.scrollLeft).toBeLessThan(60);
    const position = element.scrollLeft;
    step();
    expect(element.scrollLeft - position).toBeGreaterThan(0);
    expect(element.scrollLeft - position).toBeLessThan(60);
    element.scrollLeft = CYCLE - 2;
    step();
    expect(element.scrollLeft).toBeGreaterThan(0);
    expect(element.scrollLeft).toBeLessThan(10);

    expect(onOpen).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(focused);
  });

  it("en pantallas anchas cubre el bucle con copias tocables, sin más controles accesibles", () => {
    const { layOut } = mockAnimation();
    render(<Home pinned />);
    const element = layOut(870);
    expect(element.scrollWidth - element.clientWidth).toBeGreaterThan(CYCLE);
    expect(within(carousel()!).getAllByRole("button")).toHaveLength(8);
    const copy = element.querySelector(".hm2-carousel-copy:last-child")!;
    expect(copy.getAttribute("aria-hidden")).toBe("true");
    expect(copy.querySelector("button[inert]")).toBeTruthy();
    fireEvent.click(copy);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "sos" }));
  });

  it("se detiene con el puntero encima, con el foco dentro y mientras se arrastra", () => {
    const { layOut, step } = mockAnimation();
    render(<Home pinned />);
    const element = layOut();
    const group = carousel()!.querySelector<HTMLElement>(".hm2-carousel")!;

    fireEvent.pointerEnter(group);
    step();
    expect(element.scrollLeft).toBe(0);
    fireEvent.pointerLeave(group);

    fireEvent.focus(tile("medications"));
    step();
    expect(element.scrollLeft).toBe(0);
    fireEvent.blur(tile("medications"), { relatedTarget: tile("plan") });
    step();
    expect(element.scrollLeft).toBe(0);
    fireEvent.blur(tile("plan"), { relatedTarget: document.body });

    fireEvent.pointerDown(tile("plan"), { pointerId: 1 });
    step();
    expect(element.scrollLeft).toBe(0);
    fireEvent.pointerUp(document.body, { pointerId: 1 });
    step();
    expect(element.scrollLeft).toBe(0);
    // La inercia del deslizamiento también cuenta como interacción.
    element.scrollLeft = 30;
    fireEvent.scroll(element);
    step(60);
    expect(element.scrollLeft).toBe(30);
    step(60);
    expect(element.scrollLeft).toBeGreaterThan(30);
  });

  it("si se quita con el puntero encima, al volver a fijarse avanza de nuevo", () => {
    const { layOut, step } = mockAnimation();
    const view = render(<Home pinned />);
    fireEvent.pointerEnter(carousel()!.querySelector(".hm2-carousel")!);
    view.rerender(<Home pinned={false} />);
    step();
    view.rerender(<Home pinned />);
    const element = layOut();
    step();
    expect(element.scrollLeft).toBeGreaterThan(0);
  });

  it("con movimiento reducido no avanza solo ni necesita copias y sigue deslizable", () => {
    reducedMotion(true);
    const { layOut, step } = mockAnimation();
    render(<Home pinned />);
    const element = layOut();
    step();
    expect(element.scrollLeft).toBe(0);
    expect(element.children).toHaveLength(8);
    expect(tiles()).toHaveLength(8);
  });

  it("al quitarse deja de avanzar", async () => {
    const { layOut, step } = mockAnimation();
    const view = render(<Home pinned />);
    const element = layOut();
    view.rerender(<Home pinned={false} />);
    step();
    expect(element.scrollLeft).toBe(0);
    await waitFor(() => expect(carousel()).toBeNull());
  });

  it.each([
    ["exercise", "[data-for-today='exercise']"],
    ["nutrition", "[data-for-today='nutrition']"],
    // Protocolo no equivale a Hidratación: va a "Ver todo", como los demás.
    ["protocol", "[data-for-today-all]"],
    ["medications", "[data-for-today-all]"],
    ["sos", "[data-for-today-all]"],
  ])("si se quita con el foco en %s, el foco pasa a su equivalente visible", async (id, target) => {
    const view = render(<Home pinned />);
    act(() => tile(id).focus());
    expect(document.activeElement).toBe(tile(id));
    view.rerender(<Home pinned={false} />);
    await waitFor(() => expect(carousel()).toBeNull());
    expect(document.activeElement).toBe(document.querySelector(target));
    expect(onOpen).not.toHaveBeenCalled();
  });

});
