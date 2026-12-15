import { afterEach, expect, it, vi } from "vitest";
import { VisibleControls } from "../visible";

afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(document, "elementFromPoint");
  vi.restoreAllMocks();
});

function form(screen: string, markup: string) {
  document.body.innerHTML = `<form>${markup}<button type="submit">Guardar</button></form>`;
  const node = document.querySelector("form")!.querySelector<HTMLElement>("ion-button,ion-checkbox,button")!;
  const submit = document.querySelector<HTMLElement>("[type=submit]")!;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0,0,80,40));
  const pilot = new VisibleControls(() => ({ screen, owner: "qa" }));
  const observe = (target: HTMLElement) => {
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
    return pilot.observe().nodes[0];
  };
  return { node, submit, observe, pilot };
}

it.each([
  ["wellness-checkin", '<ion-button class="wc-step">Subir dolor</ion-button>'],
  ["wellness-checkin", '<section class="wc-symptoms"><ion-checkbox class="wc-chip">Mareo</ion-checkbox></section>'],
  ["wellness-symptoms", '<div class="hs-form"><button type="button" aria-pressed="false" class="hs-chip">Fatiga</button></div>'],
  ["wellness-supplements-new", '<div class="sp-dose-row"><ion-button class="ia-stepper-button">Aumentar dosis</ion-button></div>'],
])("editar %s no autoriza el envío del formulario", async (screen, markup) => {
  const { node, submit, observe, pilot } = form(screen, markup);
  const decide = vi.fn(async () => false);
  const save = vi.fn((e: Event) => e.preventDefault());
  submit.addEventListener("click", save);
  const tap = (ref: string) => pilot.act({ action: "tap", ref }, new AbortController().signal,
    async () => {}, decide);
  const field = observe(node);
  expect(field.risk).toBe("free");
  expect(await tap(field.ref)).toBe("dispatched");
  expect(decide).not.toHaveBeenCalled();
  expect(await tap(observe(submit).ref)).toBe("cancelled");
  expect(decide).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
  node.setAttribute("data-vita-risk", "confirm");
  expect(observe(node).risk).toBe("confirm");
  node.setAttribute("disabled", "");
  expect(observe(node).risk).toBe("blocked");
});

it("no libera la dosis de un medicamento por compartir el componente", () => {
  const { node, observe } = form("medications",
    '<div class="sp-dose-row"><ion-button class="ia-stepper-button">Aumentar dosis</ion-button></div>');
  expect(observe(node).risk).not.toBe("free");
});
