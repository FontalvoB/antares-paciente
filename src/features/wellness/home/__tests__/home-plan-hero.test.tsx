/**
 * Resumen del plan en Inicio (AWA-214): día y semana reales, objetivo
 * verificado, actividades confirmadas, pasos del protocolo, CTA y Tu Progreso.
 * Lo desconocido no se pinta con un valor inventado.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { HomeRemainingTrigger } from "../HomeRemaining";
import { HomeTodayCard } from "../HomeTodayCard";
import { verifiedPlanGoal } from "../home-plan-goal";
import type { HomeToday } from "../home-today";
import { normalizePlanSnapshot, type WellnessHomeData } from "../../state/wellness-home-store";

const state = vi.hoisted(() => ({ navigate: vi.fn(), lang: "es" as "es" | "en" }));

vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ navigate: state.navigate }) }));
vi.mock("../../../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../../../i18n/en.json");
  const t = (key: string, params?: Record<string, string>) => {
    let text = state.lang === "en" ? ((english as Record<string, string>)[key] ?? key) : key;
    for (const [name, value] of Object.entries(params ?? {})) text = text.replaceAll(`{${name}}`, value);
    return text;
  };
  return { useT: () => t, useI18n: () => ({ t, lang: state.lang }) };
});

function today(overrides: Partial<HomeToday> = {}): HomeToday {
  return {
    status: "ready", date: "2026-12-10", day: 39, paused: false,
    steps: { value: 2, goal: 5, nextStep: "vitals" },
    completedStepIds: ["exercise", "diet"],
    water: { value: 1200, goal: 2500 }, kcal: { value: null, goal: 1800 },
    streak: 3, closeDayOpen: true, ...overrides,
  };
}

const handlers = { onOpen: vi.fn(), onOpenStep: vi.fn(), onRetry: vi.fn(), onOpenMetrics: vi.fn() };
function renderCard(data: HomeToday, props: Partial<{ goal: string | null; motorPlan: boolean; totalDays: number; statusMessage: string }> = {}) {
  return render(
    <HomeTodayCard today={data} totalDays={props.totalDays ?? 365} goal={props.goal ?? null}
      motorPlan={props.motorPlan ?? true} statusMessage={props.statusMessage} stepsUnavailable={false} {...handlers}
      trailing={<HomeRemainingTrigger count={3} expanded={false} onOpen={vi.fn()} />} />,
  );
}

/** Ionic no expone rol en jsdom: la tarjeta es el ion-button que contiene "Tu Progreso". */
const progressCard = () => screen.getByText("Tu Progreso").closest("ion-button") as HTMLElement;

beforeEach(() => { state.lang = "es"; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("HomeTodayCard: resumen del plan (AWA-214)", () => {
  it("muestra día, semana y progreso del año con el denominador real", () => {
    renderCard(today());
    expect(screen.getByRole("heading", { name: "Tu plan de hoy" })).toBeTruthy();
    expect(screen.getByText("Día 39 de 365")).toBeTruthy();
    expect(screen.getByText("Semana 6 de 53")).toBeTruthy();
    const progress = progressCard();
    expect(progress.textContent).toContain("39 de 365 días · 11% del año");
    fireEvent.click(progress);
    expect(state.navigate).toHaveBeenCalledWith("wellness-year");
  });

  it("deriva semana y porcentaje del total recibido, no de 365 fijo", () => {
    renderCard(today({ day: 10 }), { totalDays: 100 });
    expect(screen.getByText("Día 10 de 100")).toBeTruthy();
    expect(screen.getByText("Semana 2 de 15")).toBeTruthy();
    expect(progressCard().textContent).toContain("10% del año");
  });

  it("con el día desconocido no inventa día, semana ni porcentaje", () => {
    renderCard(today({ day: null }));
    expect(screen.queryByText(/Semana/)).toBeNull();
    expect(screen.getAllByText("Día del plan no disponible").length).toBeGreaterThan(0);
    const progress = progressCard();
    expect(progress.textContent).not.toMatch(/%/);
    expect(progress.querySelector("ion-progress-bar")).toBeNull();
  });

  it("anillo con las actividades confirmadas", () => {
    renderCard(today());
    const ring = screen.getByRole("progressbar", { name: "Actividades completadas" });
    expect(ring.getAttribute("aria-valuetext")).toBe("2 de 5 pasos");
    expect(within(ring).getByText("2/5")).toBeTruthy();
    const caption = ring.nextElementSibling;
    expect(caption?.matches(".hm2-hero-ring-caption")).toBe(true);
    expect(caption?.textContent).toBe("Actividades completadas");
    expect(caption?.getAttribute("aria-hidden")).toBe("true");
  });

  it("marca un conteo largo sin abreviar el valor visible ni el accesible", () => {
    renderCard(today({ steps: { value: 10, goal: 10, nextStep: null } }));
    const ring = screen.getByRole("progressbar", { name: "Actividades completadas" });
    expect(ring.getAttribute("aria-valuetext")).toBe("10 de 10 pasos");
    expect(within(ring).getByText("10/10").hasAttribute("data-wide")).toBe(true);
  });

  it("sin pasos confirmados muestra «—» y ni anillo con valor ni lista de pasos", () => {
    renderCard(today({ steps: null, completedStepIds: undefined }));
    expect(screen.queryByRole("progressbar", { name: "Actividades completadas" })).toBeNull();
    const ring = screen.getByText("—").closest(".hm2-hero-ring-unknown");
    expect(ring?.nextElementSibling?.textContent).toBe("Actividades completadas");
    expect(ring?.parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByText(/\d\/5/)).toBeNull();
    expect(screen.queryByRole("list", { name: "Pasos del protocolo" })).toBeNull();
    expect(screen.getByLabelText(/^Continuar mi plan: Pasos no disponibles/)).toBeTruthy();
  });

  it("muestra el objetivo verificado o un título neutro", () => {
    const view = renderCard(today(), { goal: "Bajar de peso" });
    expect(screen.getByText("Objetivo")).toBeTruthy();
    expect(screen.getByText("Bajar de peso")).toBeTruthy();
    expect(screen.getByText("Plan del Motor 365")).toBeTruthy();
    view.unmount();
    renderCard(today(), { goal: null, motorPlan: false });
    expect(screen.queryByText("Objetivo")).toBeNull();
    expect(screen.queryByText("Bajar de peso")).toBeNull();
    expect(screen.getByText("Tu plan de bienestar")).toBeTruthy();
    expect(screen.getByText("Plan personalizado con IA")).toBeTruthy();
  });

  it("los pasos reales abren su pantalla y el CTA abre el protocolo", () => {
    renderCard(today());
    const list = screen.getByRole("list", { name: "Pasos del protocolo" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(screen.getByLabelText("Vitales: Siguiente"));
    expect(handlers.onOpenStep).toHaveBeenCalledWith("wellness-vitals");
    fireEvent.click(screen.getByLabelText(/^Continuar mi plan: 2 de 5 pasos\. Abrir protocolo de hoy$/));
    expect(handlers.onOpen).toHaveBeenCalledOnce();
  });

  it("separa Agua y Kcal, conserva «—» para lo no registrado y abre Nutrición", () => {
    const { container } = renderCard(today());
    const metrics = screen.getByLabelText("Agua: 1,2 / 2,5 L. Kcal: — / 1.800. Abrir Nutrición de hoy");
    expect(container.querySelector(".hm2-hero")?.textContent).not.toContain("Agua");
    expect(container.querySelector(".hm2-hero")?.nextElementSibling).toBe(metrics);
    expect(metrics.nextElementSibling?.textContent).toContain("Tu Progreso");
    fireEvent.click(metrics);
    expect(handlers.onOpenMetrics).toHaveBeenCalledOnce();
    expect(screen.getByText("1,2 / 2,5 L")).toBeTruthy();
    expect(screen.getByText("— / 1.800")).toBeTruthy();
  });

  it("separa los chips de día y semana de la píldora anclada al final", () => {
    const { container } = renderCard(today());
    const chipList = container.querySelector<HTMLElement>(".hm2-hero-chips > .hm2-hero-chip-list")!;
    expect(within(chipList).getByText("Día 39 de 365")).toBeTruthy();
    expect(within(chipList).getByText("Semana 6 de 53")).toBeTruthy();
    expect(container.querySelector(".hm2-hero-chips > [data-remaining-trigger='pending']"))
      .toBe(screen.getByLabelText("Te quedan 3: acciones de hoy"));
  });

  it("en pausa avisa y oculta los pasos", () => {
    renderCard(today({ paused: true }));
    expect(screen.getByRole("status").textContent).toBe("Plan en pausa");
    expect(screen.queryByRole("list", { name: "Pasos del protocolo" })).toBeNull();
  });

  it("no disponible ofrece reintentar, sin disparador ni Tu Progreso", () => {
    const { container } = renderCard(today({ status: "unavailable" }), { statusMessage: "Plan bloqueado" });
    expect(screen.getByRole("status").textContent).toBe("Plan bloqueado");
    expect(container.querySelector("[data-remaining-trigger]")).toBeNull();
    fireEvent.click(screen.getByText("Reintentar"));
    expect(handlers.onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText("Tu Progreso")).toBeNull();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    renderCard(today(), { goal: "Bajar de peso" });
    expect(screen.getByText("Day 39 of 365")).toBeTruthy();
    expect(screen.getByText("Week 6 of 53")).toBeTruthy();
    expect(screen.getByText("Lose weight")).toBeTruthy();
    expect(screen.getByLabelText(/^Continue my plan: 2 of 5 steps/)).toBeTruthy();
    expect(screen.getByLabelText("3 to go: today's actions").textContent).toBe("3 to go");
  });

  it.each([
    ["es", "Te queda 1", "Te queda 1: acciones de hoy"],
    ["en", "1 to go", "1 to go: today's actions"],
  ] as const)("usa el singular en %s, con el texto visible al inicio del nombre accesible", (lang, visible, name) => {
    state.lang = lang;
    render(<HomeRemainingTrigger count={1} expanded={false} onOpen={vi.fn()} />);
    expect(screen.getByLabelText(name).textContent).toBe(visible);
  });
});

describe("verifiedPlanGoal (AWA-214)", () => {
  const plan = (goal: "bajar" | "masa" | "def", goalOwner: string | null | undefined = null) =>
    ({ isDemo: false, plan: { goal, startDate: "2026-11-02", goalOwner } }) as unknown as Pick<WellnessHomeData, "isDemo" | "plan">;
  const ready = (startDate?: string) => ({
    kind: "ready" as const,
    day: { today: 39, todayLocalDate: "2026-12-10", status: { state: "active" as const }, logStatus: "open" as const, streak: 0, startDate, real: true },
  });

  it("el plan de ejemplo nunca da objetivo", () => {
    expect(verifiedPlanGoal({ ...plan("bajar"), isDemo: true }, { kind: "legacy" }, null)).toBeNull();
  });
  it("modo local sin cuenta: el objetivo guardado", () => {
    expect(verifiedPlanGoal(plan("masa"), { kind: "legacy" }, null)).toBe("Subir masa muscular");
  });
  it("no presenta como elegido el objetivo por defecto de un registro antiguo", () => {
    const old = normalizePlanSnapshot({ startDate: "2026-11-02", goalOwner: "acct" })!;
    expect(old.goal).toBe("bajar");
    expect(verifiedPlanGoal({ isDemo: false, plan: old }, ready("2026-11-02"), "acct")).toBeNull();
  });
  it("con cuenta del Motor exige dueño y fecha del plan vigente", () => {
    const owned = plan("def", "acct");
    expect(verifiedPlanGoal(owned, ready("2026-11-02"), "acct")).toBe("Definir");
    expect(verifiedPlanGoal(owned, ready("2026-11-02"), "other")).toBeNull();
    expect(verifiedPlanGoal(plan("def"), ready("2026-11-02"), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, ready("2026-10-01"), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, ready(undefined), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { ...ready("2026-11-02"), stale: true }, "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { kind: "legacy" }, "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { kind: "locked" }, "acct")).toBeNull();
  });
});
