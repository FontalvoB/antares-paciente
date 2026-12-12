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
  expect(button.style.getPropertyValue("--orb-lift")).toBe("0px");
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
