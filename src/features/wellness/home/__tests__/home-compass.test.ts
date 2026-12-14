import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPASS_DOCK_TOP, homeCompassAction, useCompassVisibility } from "../home-compass";
import type { HomeToday, MotorDayView } from "../home-today";

const date = "2026-12-11";
const complete = ["exercise", "diet", "vitals", "emotional", "chest"] as const;
const today: HomeToday = {
  status: "ready", date, day: 8, paused: false, steps: null,
  completedStepIds: ["exercise", "diet"], water: null, kcal: null, streak: null, closeDayOpen: true,
};
const motor: Extract<MotorDayView, { kind: "ready" }> = {
  kind: "ready", day: {
    today: 8, todayLocalDate: date, status: { state: "active" },
    logStatus: "open", streak: 1, real: true, personId: "person",
  },
};
const pick = (day: HomeToday = today, source: MotorDayView = motor, account: string | null = "account") =>
  homeCompassAction(day, source, account);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const at = (el: Element, top: number, bottom = top + 60) => {
  el.getBoundingClientRect = () => ({ top, bottom } as DOMRect);
};

describe("Visibilidad de Brújula", () => {
  it("se fija cuando el botón del plan llega a su lugar arriba y se suelta al volver", async () => {
    const root = document.createElement("div");
    at(root, 10);
    const getScrollElement = vi.fn(async () => root);
    const content = Object.assign(document.createElement("ion-content"), { getScrollElement });
    const contentRef = { current: content };
    const hero = document.createElement("section");
    hero.className = "hm2-hero";
    const button = document.createElement("div");
    button.className = "hm2-compass-inline";
    hero.append(button);
    const plan = document.createElement("div");
    plan.append(hero);
    const planRef = { current: plan };
    const removeListener = vi.spyOn(root, "removeEventListener");

    const { result, rerender } = renderHook((hasPlan: boolean) => useCompassVisibility(contentRef, planRef, hasPlan), {
      initialProps: false,
    });
    expect(result.current).toBe(false);
    expect(getScrollElement).not.toHaveBeenCalled();

    at(button, 400);
    await act(async () => { rerender(true); });
    expect(getScrollElement).toHaveBeenCalledOnce();
    expect(result.current).toBe(false);

    const scrollTo = (top: number) => act(() => {
      at(button, top);
      root.dispatchEvent(new Event("scroll"));
    });
    scrollTo(10 + COMPASS_DOCK_TOP); // Justo en el lugar de la barra: aún no.
    expect(result.current).toBe(false);
    scrollTo(10 + COMPASS_DOCK_TOP - 1);
    expect(result.current).toBe(true);
    scrollTo(-200);
    expect(result.current).toBe(true);
    scrollTo(40);
    expect(result.current).toBe(false);

    // Sin botón, se fija al salir toda la tarjeta.
    button.remove();
    at(hero, -300, 10 + COMPASS_DOCK_TOP);
    await act(async () => { root.dispatchEvent(new Event("scroll")); });
    expect(result.current).toBe(false);
    at(hero, -300, 10 + COMPASS_DOCK_TOP - 1);
    await act(async () => { root.dispatchEvent(new Event("scroll")); });
    expect(result.current).toBe(true);

    rerender(false);
    expect(result.current).toBe(false);
    expect(removeListener).toHaveBeenCalledWith("scroll", expect.any(Function));
  });
});

describe("Brújula de Inicio", () => {
  it("abre el primer paso pendiente con los destinos existentes y avanza con un estado confirmado", () => {
    expect(pick()).toMatchObject({
      tone: "next", label: "Signos vitales", screen: "wellness-vitals", progress: { done: 2, total: 5 },
    });
    expect(pick({ ...today, completedStepIds: ["exercise", "diet", "vitals"] })).toMatchObject({
      label: "Bienestar emocional", screen: "protocol", progress: { done: 3, total: 5 },
    });
    expect(pick({ ...today, completedStepIds: [] })).toMatchObject({ screen: "wellness-exercise" });
  });

  it("no presenta avance con datos ausentes, de otro día, no confirmados o sin sesión", () => {
    const states = [
      pick({ ...today, completedStepIds: undefined }),
      pick({ ...today, status: "unavailable" }),
      pick({ ...today, date: "2026-12-12" }),
      pick(today, { ...motor, stale: true }),
      pick(today, { ...motor, day: { ...motor.day, real: false } }),
      pick(today, { kind: "unlinked" }),
      pick(today, motor, null),
    ];
    for (const action of states) {
      expect(action).toMatchObject({ tone: "rest", screen: "wellness-plan" });
      expect(action.progress).toBeUndefined();
    }
  });

  it("mantiene acceso al programa para un plan pausado sin sugerir pasos ni cierre", () => {
    expect(pick({ ...today, paused: true, completedStepIds: complete })).toMatchObject({
      tone: "rest", eyebrow: "Plan en pausa", screen: "wellness-plan",
    });
  });

  it("distingue protocolo completo, revisión disponible y cierre confirmado", () => {
    const finished = { ...today, completedStepIds: complete };
    expect(pick(finished)).toMatchObject({ tone: "close", screen: "wellness-checkin" });
    expect(pick(finished, { ...motor, day: { ...motor.day, personId: undefined } })).toMatchObject({
      tone: "done", label: "Ver protocolo", screen: "protocol",
    });
    expect(pick(finished, { ...motor, day: { ...motor.day, logStatus: "missing" } })).toMatchObject({
      tone: "done", label: "Ver protocolo", screen: "protocol",
    });
    expect(pick(today, { ...motor, day: { ...motor.day, logStatus: "recorded" } })).toMatchObject({
      tone: "done", eyebrow: "Día cerrado", label: "Ver resumen", screen: "wellness-checkin",
    });
    expect(pick(today, { ...motor, day: { ...motor.day, logStatus: "recorded", personId: undefined } }))
      .toMatchObject({ tone: "rest", screen: "wellness-plan" });
  });
});
