import { describe, expect, it } from "vitest";
import {
  MAX_BACK_STACK,
  canGoBackFrom,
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
});
