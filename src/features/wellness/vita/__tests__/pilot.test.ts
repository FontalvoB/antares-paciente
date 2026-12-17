import { afterEach, describe, expect, it, vi } from "vitest";
import { consentGate, fromWire, OFF_CONTRACT, parseFrame, pilotControl, safeToMove, sessionLost, toWire, visit } from "../pilot";
import { ApiError } from "../../../../utils/apiClient";
import contract from "../pilot-catalog.json";
import { vitaScreens } from "../../../../utils/vitaActions";

const frame = { planVersion: 1, revision: 1, screen: "home", index: 0 };
const move = { type: "navigate", destination: "wellness-exercise" };

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("piloto", () => {
  it("mantiene la paridad con las pantallas del catálogo", () => {
    const screens = Object.keys(vitaScreens).filter(s => !(OFF_CONTRACT as readonly string[]).includes(s));
    expect(contract.catalog.navigate.map(fromWire).sort()).toEqual(screens.sort());
  });
  it.each(contract.catalog.navigate)("admite %s sin rutas arbitrarias", wire => {
    const steps = [{ ...move, destination: wire }];
    expect(parseFrame({ ...frame, steps }).steps).toEqual([{ ...move, destination: fromWire(wire) }]);
    expect(() => parseFrame({ ...frame, steps: [...steps, { type: "tap", target: "save" }] })).toThrow();
  });
  it("«Tus puntos» queda fuera del contrato: Vita no navega ahí y el servidor ve Inicio (AWA-218)", () => {
    expect(contract.catalog.navigate).not.toContain("wellness-points");
    expect(fromWire("wellness-points")).toBeNull();
    expect(toWire("wellness-points")).toBe("home");
  });
  it("traduce Salud al nombre del contrato compartido en ambos sentidos (AWA-217)", () => {
    expect(contract.catalog.navigate).toContain("wellness-weight");
    expect(contract.catalog.navigate).not.toContain("wellness-health");
    expect(fromWire("wellness-weight")).toBe("wellness-health");
    expect(toWire("wellness-health")).toBe("wellness-weight");
    expect(toWire("wellness-exercise")).toBe("wellness-exercise");
    expect(fromWire("wellness-health")).toBeNull();
    expect(parseFrame({ ...frame, screen: "wellness-weight", steps: [move] }).screen).toBe("wellness-health");
  });
  it("rechaza versión desconocida, exceso y repeticiones de una propuesta", () => {
    const capture = { type: "capture_proposal", kind: "record_water", campos: { amountMl: 100 },
      proposalId: "demo", expiresAt: "2099-01-01T00:00:00Z", resumen: "Agua",
      requiresAdditionalConfirmation: false };
    expect(parseFrame({ ...frame, steps: [capture, move] }).steps).toHaveLength(2);
    expect(() => parseFrame({ ...frame, steps: [capture, capture] })).toThrow();
    const weight = { ...capture, proposalId:"another", kind:"record_measurement",
      campos:{metricCode:"weight", value:65, unitCode:"kg"} };
    const batch = {...frame,supportsBatch:true};
    expect(parseFrame({...batch,steps:[capture,weight,move]}).steps).toHaveLength(3);
    expect(()=>parseFrame({...frame,steps:[capture,weight]})).toThrow();
    expect(()=>parseFrame({...batch,steps:[capture,move,weight]})).toThrow();
    expect(()=>parseFrame({...batch,steps:[capture,{...weight,requiresAdditionalConfirmation:true}]})).toThrow();
    expect(() => parseFrame({ ...frame, steps: Array(6).fill(move) })).toThrow();
    expect(() => parseFrame({ ...frame, planVersion: 2, steps: [move] })).toThrow();
  });
  it("solo permite la tarjeta pendiente de la bandeja activa, nunca marcar todas", () => {
    const modal = document.createElement("ion-modal");
    modal.className = "show-modal notifications-modal";
    modal.innerHTML = '<div class="nt-sheet" data-vita-unread="1"><button class="nt-card unread"></button><button class="nt-mark-all"></button></div>';
    document.body.append(modal);
    try {
      const card = modal.querySelector(".nt-card");
      expect(safeToMove()).toBe(false);
      expect(safeToMove(modal)).toBe(false);
      expect(safeToMove(null,modal.querySelector(".nt-mark-all"))).toBe(false);
      expect(safeToMove(null,card)).toBe(true);
      modal.dataset.vitaDirty = "true";
      expect(safeToMove(null,card)).toBe(false);
    } finally { modal.remove(); }
  });
  it("solo permite editar en la hoja de peso identificada y sin otros bloqueos", () => {
    const modal = document.createElement("ion-modal");
    modal.className = "show-modal wc-sheet";
    document.body.append(modal);
    expect(safeToMove()).toBe(false);
    expect(safeToMove(modal)).toBe(true);
    modal.dataset.vitaDirty = "true";
    expect(safeToMove(modal)).toBe(false);
    delete modal.dataset.vitaDirty;
    const other = modal.cloneNode() as HTMLElement;
    document.body.append(other);
    expect(safeToMove(modal)).toBe(false);
    modal.remove();
    other.remove();
  });
  it("protege el borrador editado", () => {
    const input = document.createElement("input");
    document.body.className = "router-page";
    document.body.append(input);
    input.value = "búsqueda prellenada";
    expect(safeToMove()).toBe(true);
    input.dataset.vitaDirty = "true";
    expect(safeToMove()).toBe(false);
    document.body.className = "";
  });
  it("espera el desplazamiento suave antes de volar", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const node = document.createElement("div");
    const orb = document.createElement("div");
    node.dataset.vitaTarget = "nutrition.summary";
    node.getClientRects = vi.fn().mockReturnValue([{}]);
    node.scrollIntoView = vi.fn();
    let reads = 0;
    node.getBoundingClientRect = () => new DOMRect(0, Math.max(20, 100 - ++reads * 10), 40, 40);
    orb.animate = vi.fn().mockImplementation(() => {
      expect(reads).toBeGreaterThan(8);
      return { finished: Promise.resolve() };
    });
    document.body.append(node, orb);
    await visit("nutrition.summary", undefined, orb, new AbortController().signal);
    expect(node.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));
    expect(orb.animate).toHaveBeenCalledOnce();
  });
  it("el muro de permiso detiene la visita sin aceptar por la persona", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const accept = vi.fn();
    document.body.innerHTML = '<section class="wellness-privacy-gate"><button>Aceptar</button></section>';
    document.querySelector("button")!.onclick = accept;
    const signal = new AbortController().signal;
    expect(consentGate()).not.toBeNull();
    await expect(visit("screen.heading", "wellness-health", document.createElement("div"), signal))
      .rejects.toThrow("PILOT_CONSENT");
    expect(accept).not.toHaveBeenCalled();
  });
  it("movimiento reducido, adaptador local y cancelación sin clic sintético", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const orb = document.createElement("div");
    const node = document.createElement("button");
    node.getClientRects = vi.fn().mockReturnValue([{}]);
    node.scrollIntoView = vi.fn();
    const click = vi.fn();
    const run = vi.fn();
    node.onclick = click;
    document.body.append(node, orb);
    pilotControl("nutrition.entry", run, () => true)(node);
    const controller = new AbortController();
    await visit("nutrition.entry", undefined, orb, controller.signal, true);
    expect(run).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
    expect(node.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "instant" }));
    controller.abort();
    await expect(visit("nutrition.entry", undefined, orb, controller.signal, true)).rejects.toThrow();
    expect(run).toHaveBeenCalledOnce();
  });
});

describe("sesión del piloto perdida", () => {
  it("solo el código propio permite abrir otra", () => {
    const error = (status: number, detail?: string) => new ApiError({ message: "x", status, detail });
    expect(sessionLost(error(409, "VITA_PILOT_SESSION_LOST"))).toBe(true);
    for (const other of [error(409, "VITA_PILOT_STALE"), error(403, "VITA_PILOT_SESSION_LOST"), error(409), Error("VITA_PILOT_SESSION_LOST"), undefined])
      expect(sessionLost(other)).toBe(false);
  });
});
