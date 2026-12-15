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

function doseEditor(screen="wellness-supplements-new") {
  const f=form(screen,'<div class="sp-dose-row" data-vita-draft="supplement-dose">'+
    '<span class="ia-stepper-value" tabindex="0" role="spinbutton" aria-label="Dose" '+
    'aria-valuenow="1" aria-valuemin="0.5" aria-valuemax="1000"></span></div>');
  const spin=document.querySelector<HTMLElement>('[role="spinbutton"]')!;
  const controller=new AbortController();
  const decide=vi.fn(async()=>false);
  const key=vi.fn((event:KeyboardEvent)=>{
    const current=Number(spin.getAttribute("aria-valuenow"));
    spin.setAttribute("aria-valuenow",String(current+(event.key==="ArrowUp"?0.5:-0.5)));
  });
  spin.addEventListener("keydown",key);
  const snapshot=f.observe(spin);
  const edit=(value:string)=>f.pilot.act({action:"type",ref:snapshot.ref,value},controller.signal,async()=>{},decide);
  return {...f,edit,spin,snapshot,controller,key,decide};
}

it.each(["2","two","dos"])("ajusta el borrador con las teclas del selector: %s",async value=>{
  const f=doseEditor();
  expect(f.snapshot).toMatchObject({name:"Dosis",role:"spinbutton",risk:"free"});
  expect(await f.edit(value)).toBe("dispatched");
  expect(f.spin.getAttribute("aria-valuenow")).toBe("2");
  expect(f.key).toHaveBeenCalledTimes(2);
  expect(f.observe(f.spin).value).toBeUndefined();
  expect(f.observe(f.submit).risk).toBe("confirm");
  expect(f.decide).not.toHaveBeenCalled();
});
it.each(["0","1.25","1001","dos veces","-1","NaN"])("no inicia una edición inválida: %s",async value=>{
  const f=doseEditor();
  expect(await f.edit(value)).toBe("unsupported");
  expect(f.key).not.toHaveBeenCalled();
});
it("no escribe en Medicamentos ni sobre una dosis editada manualmente",async()=>{
  const medication=doseEditor("medications");
  expect(medication.snapshot.risk).not.toBe("free");
  expect(await medication.edit("2")).not.toBe("dispatched");
  expect(medication.key).not.toHaveBeenCalled();
  const f=doseEditor();
  f.spin.setAttribute("aria-valuenow","3");
  expect(await f.edit("2")).toBe("stale");
  expect(f.key).not.toHaveBeenCalled();
});
it("si el titular interrumpe se detienen los incrementos del borrador",async()=>{
  const f=doseEditor();
  f.spin.addEventListener("keydown",()=>f.controller.abort(),{once:true});
  expect(await f.edit("2")).not.toBe("dispatched");
  expect(f.key).toHaveBeenCalledOnce();
  expect(f.decide).not.toHaveBeenCalled();
});
