import { afterEach, expect, it, vi } from "vitest";
import { VisibleControls } from "../visible";

const language = document.documentElement.lang;
afterEach(() => {
  document.documentElement.lang = language;
  document.body.replaceChildren();
  Reflect.deleteProperty(document, "elementFromPoint");
  vi.restoreAllMocks();
});

it.each([["0","0"],["2","2"],["dato externo",undefined],[null,undefined]])(
  "identifica la pestaña de reportes sin compartir notas (%s)", (count,expected) => {
    document.body.innerHTML = `<div class="ion-page"><div class="medications-tabs">
      <ion-segment-button data-vita-read="symptom-reports">Reports</ion-segment-button>
      </div><section class="medications-effects">Nota privada</section></div>`;
    if (count !== null) document.querySelector("section")!.setAttribute("data-vita-reports",count);
    const node = document.querySelector("ion-segment-button");
    vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockReturnValue(new DOMRect(0,0,80,40));
    Object.defineProperty(document,"elementFromPoint",{configurable:true,value:()=>node});
    const observe = (screen:string) => new VisibleControls(() => ({screen,owner:"qa"})).observe().nodes;
    expect(observe("medications")[0]).toMatchObject({name:"Reportes",role:"tab",risk:"free",value:expected});
    expect(JSON.stringify(observe("medications"))).not.toContain("Nota privada");
    expect(observe("home")[0].name).not.toBe("Reportes");
  },
);
