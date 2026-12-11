import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { homeCompassAction, useCompassVisibility } from "../home-compass";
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

describe("Visibilidad de Brújula", () => {
  it("usa el scroll de Ionic y solo muestra la barra después del borde inferior de la tarjeta", async () => {
    const root = document.createElement("div");
    const getScrollElement = vi.fn(async () => root);
    const content = Object.assign(document.createElement("ion-content"), { getScrollElement });
    const contentRef = { current: content };
    const hero = document.createElement("section");
    hero.className = "hm2-hero";
    const plan = document.createElement("div");
    plan.append(hero);
    const planRef = { current: plan };
    const observe = vi.fn();
    const disconnect = vi.fn();
    const observers: { notify: IntersectionObserverCallback; options?: IntersectionObserverInit }[] = [];
    vi.stubGlobal("IntersectionObserver", class {
      constructor(notify: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        observers.push({ notify, options });
      }
      observe = observe;
      disconnect = disconnect;
    });

    const { result, rerender } = renderHook((hasPlan: boolean) => useCompassVisibility(contentRef, planRef, hasPlan), {
      initialProps: false,
    });
    expect(result.current).toBe(false);
    expect(getScrollElement).not.toHaveBeenCalled();

    await act(async () => { rerender(true); });
    expect(result.current).toBe(false);
    expect(getScrollElement).toHaveBeenCalledOnce();
    expect(observers[0]?.options?.root).toBe(root);
    expect(observe).toHaveBeenCalledWith(hero);

    const report = (bottom: number, isIntersecting: boolean) => act(() => {
      observers[0].notify([{
        boundingClientRect: { bottom }, rootBounds: { top: 10 }, isIntersecting,
      } as IntersectionObserverEntry], {} as IntersectionObserver);
    });
    report(900, false); // La tarjeta queda debajo del área visible.
    expect(result.current).toBe(false);
    report(11, true);
    expect(result.current).toBe(false);
    report(10, true);
    expect(result.current).toBe(false);
    report(9, false);
    expect(result.current).toBe(true);
    report(11, true);
    expect(result.current).toBe(false);
    report(9, false);
    expect(result.current).toBe(true);

    rerender(false);
    expect(result.current).toBe(false);
    expect(disconnect).toHaveBeenCalledOnce();
    report(9, false);
    expect(result.current).toBe(false);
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
