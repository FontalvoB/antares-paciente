import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DockVitaOrb } from "../DockVitaOrb";

vi.mock("../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../CompanionOrb", () => ({ CompanionOrb: () => null }));

afterEach(() => {
  cleanup();
  localStorage.removeItem("vita.orb.position.v1");
  vi.useRealTimers();
});

it.each(["left", "right"])("vuelve a medir el borde %s al navegar y recibir datos, sin medir al desplazar", async edge => {
  vi.useFakeTimers();
  localStorage.setItem("vita.orb.position.v1", JSON.stringify({ edge, height: 0.5 }));
  const frame = (route: string, loaded = false) => (
    <div className="patient-layout" data-patient-screen={route}>
      <div className="patient-screen">{loaded && <button>Continuar</button>}</div>
      <div className="vita-landing"><DockVitaOrb paused={false} activeCall={false} expanded={false} /></div>
    </div>
  );
  const { container, rerender } = render(frame("prof"));
  const orb = container.querySelector<HTMLElement>(".hm2-dock-vita")!;
  const page = container.querySelector<HTMLElement>(".patient-screen")!;
  Object.defineProperty(orb, "offsetHeight", { value: 88 });
  const measure = vi.fn(() => new DOMRect(16, 680, 343, 88));
  orb.parentElement!.getBoundingClientRect = measure;
  page.getBoundingClientRect = () => new DOMRect(0, 40, 375, 640);
  rerender(frame("wellness-exercise"));
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(orb.style.getPropertyValue("--orb-lift")).toBe("-320px");
  rerender(frame("wellness-exercise", true));
  page.querySelector("button")!.getBoundingClientRect = () => new DOMRect(0, 360, 375, 50);
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(container.querySelector(".hm2-dock-vita")).toBe(orb);
  expect(orb.dataset.edge).toBe(edge);
  const y = 680 + parseFloat(orb.style.getPropertyValue("--orb-lift"));
  expect(y + 88 <= 360 || y >= 410).toBe(true);
  measure.mockClear();
  page.dispatchEvent(new Event("scroll"));
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(measure).not.toHaveBeenCalled();
});

it("en la barra superior Vita se toca, pero no se arrastra ni cambia su sitio en otras pantallas", () => {
  localStorage.setItem("vita.orb.position.v1", JSON.stringify({ edge: "left", height: 0.5 }));
  const saved = localStorage.getItem("vita.orb.position.v1");
  const press = vi.fn();
  const { container } = render(
    <div className="vita-landing" data-vita-dock="header">
      <DockVitaOrb paused={false} activeCall={false} expanded={false} onPress={press} />
    </div>,
  );
  const orb = container.querySelector<HTMLElement>(".hm2-dock-vita")!;
  const at = (clientX: number, clientY: number) => ({ clientX, clientY, pointerId: 1, isPrimary: true, button: 0 });
  fireEvent.pointerDown(orb, at(270, 88));
  fireEvent.pointerMove(orb, at(120, 500));
  expect(orb.dataset.dragging).toBeUndefined();
  fireEvent.pointerUp(orb, at(120, 500));
  expect(localStorage.getItem("vita.orb.position.v1")).toBe(saved);
  fireEvent.pointerDown(orb, at(270, 88));
  fireEvent.pointerUp(orb, at(270, 88));
  fireEvent.click(orb);
  expect(press).toHaveBeenCalled();
});
