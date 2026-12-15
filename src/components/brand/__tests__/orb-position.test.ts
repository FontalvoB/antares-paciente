import { afterEach, expect, it } from "vitest";
import { placeOrb, snapOrb } from "../orb-position";

function mount() {
  document.body.innerHTML = '<div class="patient-layout"><div class="patient-screen"><button>Continuar</button></div><div class="rail"><button></button></div></div>';
  const rail = document.querySelector<HTMLElement>(".rail")!;
  const button = rail.querySelector("button")!;
  const page = document.querySelector<HTMLElement>(".patient-screen")!;
  Object.defineProperty(button, "offsetHeight", { value: 56 });
  page.getBoundingClientRect = page.parentElement!.getBoundingClientRect = () => new DOMRect(0, 60, 440, 830);
  rail.getBoundingClientRect = () => new DOMRect(16, 790, 408, 56);
  const action = page.querySelector("button")!;
  action.getBoundingClientRect = () => new DOMRect(12, 370, 120, 44);
  return button;
}

afterEach(() => {
  document.body.replaceChildren();
  localStorage.removeItem("vita.orb.position.v1");
});

it("recuerda el borde y evita la acción al remontar el marco", () => {
  const button = mount();
  snapOrb(button, 32, 390);
  const next = mount();
  placeOrb(next);
  expect(next.dataset.edge).toBe("left");
  const top = 790 + parseFloat(next.style.getPropertyValue("--orb-lift"));
  expect(top >= 414 || top + 56 <= 370).toBe(true);
  expect(top).toBeLessThan(500);
});

it("ignora una preferencia corrupta y se queda encima del Navbar", () => {
  localStorage.setItem("vita.orb.position.v1", "{");
  const button = mount();
  placeOrb(button);
  expect(button.dataset.edge).toBe("right");
  expect(button.dataset.parked).toBe("true");
  expect(button.style.getPropertyValue("--orb-lift")).toBe("");
});

it("deja libre el anillo de progreso cuando está junto al borde preferido", () => {
  const button = mount();
  const ring = document.createElement("div");
  ring.setAttribute("role", "progressbar");
  ring.getBoundingClientRect = () => new DOMRect(320, 730, 72, 72);
  document.querySelector(".patient-screen")!.appendChild(ring);
  placeOrb(button);
  const top = 790 + parseFloat(button.style.getPropertyValue("--orb-lift"));
  const size = parseFloat(button.style.getPropertyValue("--orb-size"));
  expect(top + size).toBeLessThanOrEqual(730);
});

it("conserva el ancla flotante en una pantalla con barra y contenido en ambos bordes", () => {
  const button = mount();
  const rail = button.parentElement!;
  rail.className = "vita-landing";
  const dock = document.createElement("nav");
  dock.className = "app-dock";
  rail.before(dock);
  document.querySelector("button")!.getBoundingClientRect = () => new DOMRect(0, 60, 440, 730);

  snapOrb(button, 40, 420);
  expect(button.dataset.edge).toBe("left");
  expect(parseFloat(rail.style.getPropertyValue("--orb-lift"))).toBeCloseTo(-398);
  expect(button.dataset.parked).toBeUndefined();
});

it("conserva una posición interior al volver y limita el centro fuera del dock", () => {
  const button = mount();
  const rail = button.parentElement!;
  rail.className = "vita-landing";
  const dock = document.createElement("nav");
  dock.className = "app-dock";
  dock.getBoundingClientRect = () => new DOMRect(0,780,440,100);
  rail.before(dock);
  snapOrb(button,220,400);
  button.style.removeProperty("--orb-x");
  placeOrb(button);
  expect(parseFloat(button.style.getPropertyValue("--orb-x"))).toBeCloseTo(176);
  expect(parseFloat(rail.style.getPropertyValue("--orb-lift"))).toBeCloseTo(-418);
  snapOrb(button,900,999);
  expect(parseFloat(button.style.getPropertyValue("--orb-x"))).toBe(352);
  expect(790+parseFloat(rail.style.getPropertyValue("--orb-lift"))+56).toBeLessThan(780);
});

it.each(["button", "p"])("reserva el pie con 13 filas de %s en ambos bordes, incluso al volver", tag => {
  for (let visit = 0; visit < 2; visit++) {
    const button = mount();
    const page = document.querySelector<HTMLElement>(".patient-screen")!;
    page.getBoundingClientRect = () => new DOMRect(0, 40, 375, 722);
    button.parentElement!.getBoundingClientRect = () => new DOMRect(16, 680, 343, 56);
    page.replaceChildren();
    for (let i = 0; i < 13; i++) {
      const row = document.createElement(tag);
      row.getBoundingClientRect = () => new DOMRect(0, 40 + i * 56, 375, 50);
      page.append(row);
    }
    if (visit === 0) snapOrb(button, 18, 400);
    else placeOrb(button);
    expect(button.dataset.parked).toBe("true");
    expect(button.dataset.edge).toBe("left");
    page.replaceChildren();
    placeOrb(button);
    expect(button.dataset.parked).toBeUndefined();
    expect(parseFloat(button.style.getPropertyValue("--orb-lift"))).toBeLessThan(0);
  }
});
