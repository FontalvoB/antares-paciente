import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomeToday } from "../home/home-today";
import { CLOSE_DAY_HOUR, pickVitaSuggestion, rankVitaSuggestions } from "../vita/vita-suggestions";
import { CAPABILITIES, HOME_MODULES, HOME_MODULE_LABEL, upcomingForHome, withCommunity, withSupplements, type Capability } from "../explore/capabilities";
import { recordCapabilityUse, setNotifyInterest, takeReleasedInterests } from "../explore/explore-preferences";

// Día sintético: ningún valor representa a un paciente real.
const ready = (patch: Partial<HomeToday> = {}): HomeToday => ({
  status: "ready",
  date: "2026-12-07",
  day: 36,
  paused: false,
  steps: { value: 2, goal: 5, nextStep: "vitals" },
  water: { value: 1000, goal: 2000 },
  kcal: { value: 900, goal: 1800 },
  streak: 3,
  closeDayOpen: true,
  ...patch,
});
const at = (hour: number) => new Date(2026, 11, 7, hour, 0, 0);
const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe("avisos de Vita en Inicio", () => {
  it("ordena cierre del día, agua y siguiente paso con datos reales", () => {
    expect(ids(rankVitaSuggestions(ready(), at(CLOSE_DAY_HOUR)))).toEqual(["close-day", "water", "next-step", "ask"]);
    expect(ids(rankVitaSuggestions(ready(), at(CLOSE_DAY_HOUR - 1)))).toEqual(["water", "next-step", "ask"]);
  });

  it("cuenta los vasos que faltan con la porción real de 250 ml", () => {
    const water = rankVitaSuggestions(ready({ water: { value: 1100, goal: 2000 } }), at(9))[0];
    expect(water).toMatchObject({ id: "water", params: { count: "4" } });
    expect(rankVitaSuggestions(ready({ water: { value: 1900, goal: 2000 } }), at(9))[0].text)
      .toBe("Te falta 1 vaso de agua para tu meta de hoy.");
    // Meta cumplida o agua desconocida: no hay aviso de agua.
    expect(ids(rankVitaSuggestions(ready({ water: { value: 2000, goal: 2000 } }), at(9)))).not.toContain("water");
    expect(ids(rankVitaSuggestions(ready({ water: { value: null, goal: 2000 } }), at(9)))).not.toContain("water");
  });

  it("felicita al completar el protocolo y respeta la pausa", () => {
    expect(ids(rankVitaSuggestions(ready({ steps: { value: 5, goal: 5, nextStep: null }, water: null }), at(9))))
      .toEqual(["day-done", "ask"]);
    const paused = ids(rankVitaSuggestions(ready({ paused: true }), at(CLOSE_DAY_HOUR + 1)));
    expect(paused[0]).toBe("paused");
    expect(paused).not.toContain("close-day");
  });

  it("sin plan listo solo ofrece hablar con Vita", () => {
    for (const status of ["loading", "none", "unavailable"] as const) {
      expect(ids(rankVitaSuggestions(ready({ status }), at(20)))).toEqual(["ask"]);
    }
  });

  it("salta los avisos descartados y nunca se queda sin aviso", () => {
    expect(pickVitaSuggestion(ready(), at(9), new Set(["water"])).id).toBe("next-step");
    expect(pickVitaSuggestion(ready(), at(9), new Set(["water", "next-step", "ask"])).id).toBe("ask");
  });
});

describe("capacidades de Explora", () => {
  const upcoming = (item: Capability) => item.status === "upcoming";

  it("la rejilla de Inicio sigue el orden pedido: 12 módulos en 4 filas de 3 (HOME-EXPLORA)", () => {
    expect(HOME_MODULES).toEqual([
      "vitals", "medications", "exercise", "assessments",
      "nutrition", "weight", "symptoms", "supplements",
      "pace", "goal", "year", "community",
    ]);
    expect(new Set(HOME_MODULES).size).toBe(12);
    // Solo cambia el nombre en Inicio: dentro, el módulo sigue siendo Signos vitales.
    expect(HOME_MODULE_LABEL.vitals).toBe("Conectar dispositivo");
    expect(CAPABILITIES.find((item) => item.id === "vitals")).toMatchObject({ title: "Signos vitales", target: { screen: "wellness-vitals" } });
  });

  it("Próximamente de Inicio solo trae lo no implementado que la rejilla no muestra", () => {
    const items = withCommunity(CAPABILITIES);
    expect(ids(upcomingForHome(items, ["supplements", "community"]))).toEqual(["podcast", "academy", "sleep"]);
    // Con la casilla en Comida, Registrar suplemento sigue anunciándose como Próximamente.
    expect(ids(upcomingForHome(items, ["meal"]))).toEqual(["podcast", "supplements", "academy", "sleep"]);
    expect(upcomingForHome(withSupplements(items, { dosesToday: 0 }), []).some((item) => item.id === "supplements")).toBe(false);
    expect(upcomingForHome(items, []).every(upcoming)).toBe(true);
  });

  it("el acceso de suplementos dice Registrar suplemento o medicamento con el frasco recortado (AWA-233)", () => {
    const supplements = CAPABILITIES.find((item) => item.id === "supplements")!;
    expect(supplements.title).toBe("Registrar suplemento o medicamento");
    expect(supplements.label).toBe("Suplementos");
    expect(supplements.art.kind).toBe("object");
  });

  it("ningún módulo sin implementación se marca como disponible", () => {
    for (const id of ["podcast", "academy", "sleep", "supplements"]) {
      expect(CAPABILITIES.find((item) => item.id === id)?.status).toBe("upcoming");
    }
  });

  it("Suplementos pasa a disponible con el módulo habilitado y abre su hoja", () => {
    const find = (items: Capability[]) => items.find((item) => item.id === "supplements")!;
    expect(find(withSupplements(CAPABILITIES, null)).status).toBe("upcoming");
    const two = find(withSupplements(CAPABILITIES, { dosesToday: 2 }));
    expect(two).toMatchObject({ status: "available", target: { flow: "supplements" }, detail: { text: "{count} tomas hoy", params: { count: "2" } } });
    expect(find(withSupplements(CAPABILITIES, { dosesToday: 1 })).detail?.text).toBe("1 toma hoy");
    expect(find(withSupplements(CAPABILITIES, { dosesToday: 0 })).detail?.text).toBe("Sin tomas hoy");
  });
});

describe("preferencias de Explora por cuenta", () => {
  afterEach(() => window.localStorage.clear());

  it("conserva los cambios por cuenta si hay lectura pero no queda espacio para escribir", () => {
    const actor = "cuota";
    setNotifyInterest(actor, "podcast", true);
    const storage = window.localStorage;
    vi.stubGlobal("localStorage", {
      getItem: storage.getItem.bind(storage),
      setItem: () => { throw new DOMException("Sin espacio", "QuotaExceededError"); },
    });
    try {
      expect(setNotifyInterest(actor, "exercise", true)).toBe(false);
      expect(setNotifyInterest(actor, "podcast", false)).toBe(false);
      expect(takeReleasedInterests("otra")).toEqual([]);
      expect(takeReleasedInterests(actor)).toEqual(["exercise"]);
      expect(takeReleasedInterests(actor)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(setNotifyInterest(actor, "supplements", true)).toBe(true);
    expect(JSON.parse(localStorage.getItem("wellness.explore.v1.cuota")!)).toEqual({
      notify: ["supplements"], usage: {}, releases: ["exercise"],
    });
  });

  it("separa Avisar y uso por cuenta", () => {
    setNotifyInterest("cuenta-a", "podcast", true);
    recordCapabilityUse("cuenta-a", "community");
    const stored = (actor: string) => JSON.parse(window.localStorage.getItem(`wellness.explore.v1.${actor}`) ?? "null");
    expect(stored("cuenta-a")).toEqual({ notify: ["podcast"], usage: { community: 1 } });
    expect(stored("cuenta-b")).toBeNull();
    setNotifyInterest("cuenta-a", "podcast", false);
    expect(stored("cuenta-a").notify).toEqual([]);
  });

  it("avisa una sola vez cuando un módulo marcado ya está disponible", () => {
    setNotifyInterest("cuenta-a", "exercise", true);
    setNotifyInterest("cuenta-a", "podcast", true);
    expect(takeReleasedInterests("cuenta-a")).toEqual(["exercise"]);
    expect(takeReleasedInterests("cuenta-a")).toEqual([]);
  });

  it("revisa la disponibilidad de suplementos cuando llegan los datos de la cuenta", () => {
    setNotifyInterest("cuenta-a", "supplements", true);
    setNotifyInterest("cuenta-b", "supplements", true);
    expect(takeReleasedInterests("cuenta-a", withSupplements(CAPABILITIES, null))).toEqual([]);
    const available = withSupplements(CAPABILITIES, { dosesToday: 0 });
    expect(takeReleasedInterests("cuenta-a", available)).toEqual(["supplements"]);
    expect(takeReleasedInterests("cuenta-a", available)).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem("wellness.explore.v1.cuenta-a")!).releases).toEqual(["supplements"]);
    expect(JSON.parse(window.localStorage.getItem("wellness.explore.v1.cuenta-b")!).releases).toBeUndefined();
    expect(takeReleasedInterests("cuenta-b", available)).toEqual(["supplements"]);
  });

  it("ignora datos guardados corruptos", () => {
    window.localStorage.setItem("wellness.explore.v1.cuenta-c", "{no es json");
    expect(takeReleasedInterests("cuenta-c")).toEqual([]);
  });
});
