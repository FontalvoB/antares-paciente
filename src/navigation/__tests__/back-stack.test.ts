import { describe, expect, it } from "vitest";
import {
  MAX_BACK_STACK,
  TAB_SCREENS,
  canGoBackFrom,
  isTabScreen,
  popScreen,
  pushScreen,
} from "../back-stack";
import type { Screen } from "../../types";

describe("pila de historial de pantallas", () => {
  it("apila el origen al avanzar", () => {
    expect(pushScreen([], "home", "prof")).toEqual(["home"]);
    expect(pushScreen(["home"], "prof", "wellness-privacy")).toEqual([
      "home",
      "prof",
    ]);
  });

  it("vacía la pila al llegar a la raíz", () => {
    expect(pushScreen(["home", "prof"], "wellness-privacy", "home")).toEqual(
      [],
    );
  });

  it("un 'Volver' explícito al origen desapila en vez de crear un ciclo", () => {
    expect(pushScreen(["home", "prof"], "wellness-privacy", "prof")).toEqual([
      "home",
    ]);
  });

  it("entre pestañas hermanas la pila se reinicia a la raíz", () => {
    expect(pushScreen([], "home", "wellness-diet")).toEqual(["home"]);
    // Inicio → Nutrición → Ejercicio → Perfil: volver lleva a Inicio, no a Ejercicio.
    let stack = pushScreen([], "home", "wellness-diet");
    stack = pushScreen(stack, "wellness-diet", "wellness-exercise");
    stack = pushScreen(stack, "wellness-exercise", "prof");
    expect(stack).toEqual(["home"]);
    expect(popScreen(stack)).toEqual({ target: "home", stack: [] });
  });

  it("una pestaña con historial largo vuelve a la raíz al cambiar de pestaña", () => {
    expect(
      pushScreen(["home", "protocol", "wellness-diet"], "wellness-diet", "prof"),
    ).toEqual(["home"]);
  });

  it("de pestaña a pantalla hija sigue apilando el origen", () => {
    expect(pushScreen(["home"], "prof", "wellness-privacy")).toEqual([
      "home",
      "prof",
    ]);
    // Y desde la hija, de vuelta a su pestaña, desapila.
    expect(pushScreen(["home", "prof"], "wellness-privacy", "prof")).toEqual([
      "home",
    ]);
  });

  it("de pantalla hija a una pestaña distinta apila como cualquier destino", () => {
    expect(pushScreen(["home"], "protocol", "wellness-diet")).toEqual([
      "home",
      "protocol",
    ]);
  });

  it("solo los cuatro destinos de la barra son pestañas", () => {
    expect([...TAB_SCREENS]).toEqual([
      "home",
      "wellness-diet",
      "wellness-exercise",
      "prof",
    ]);
    expect(isTabScreen("protocol")).toBe(false);
    expect(isTabScreen("com")).toBe(false);
    expect(isTabScreen("prof")).toBe(true);
  });

  it("navegar a la misma pantalla no cambia la pila", () => {
    expect(pushScreen(["home"], "prof", "prof")).toEqual(["home"]);
  });

  it("limita el tamaño de la pila", () => {
    let stack: Screen[] = [];
    const cycle: Screen[] = ["prof", "wellness-diet", "protocol", "com"];
    let from: Screen = "home";
    for (let i = 0; i < 60; i++) {
      const to = cycle[i % cycle.length];
      stack = pushScreen(stack, from, to);
      from = to;
    }
    expect(stack.length).toBeLessThanOrEqual(MAX_BACK_STACK);
  });

  it("volver devuelve el último origen o la raíz sin historial", () => {
    expect(popScreen(["home", "prof"])).toEqual({
      target: "prof",
      stack: ["home"],
    });
    expect(popScreen([])).toEqual({ target: "home", stack: [] });
  });

  it("solo la raíz carece de 'volver'", () => {
    expect(canGoBackFrom("home")).toBe(false);
    expect(canGoBackFrom("wellness-diet")).toBe(true);
  });

  it("las vistas «Para ahora» de Inicio son empujadas y vuelven a Inicio", () => {
    const pages: Screen[] = [
      "wellness-supplements",
      "wellness-symptoms",
      "wellness-emergency",
      "wellness-weight",
    ];
    for (const page of pages) {
      expect(isTabScreen(page)).toBe(false);
      expect(canGoBackFrom(page)).toBe(true);
      const stack = pushScreen([], "home", page);
      expect(popScreen(stack)).toEqual({ target: "home", stack: [] });
    }
    // Inicio → Suplementos → Registrar suplemento: volver recorre la pila.
    let stack = pushScreen([], "home", "wellness-supplements");
    stack = pushScreen(stack, "wellness-supplements", "wellness-supplements-new");
    expect(popScreen(stack)).toEqual({ target: "wellness-supplements", stack: ["home"] });
  });
});
