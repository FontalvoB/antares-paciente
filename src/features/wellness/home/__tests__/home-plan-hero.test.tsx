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

const handlers = { onOpenStep: vi.fn(), onRetry: vi.fn(), onOpenMetrics: vi.fn() };
const nextVitals = {
  tone: "next" as const, eyebrow: "Siguiente paso", label: "Signos vitales", screen: "wellness-vitals" as const,
  progress: { done: 2, total: 5 },
};
const openProtocol = { tone: "rest" as const, eyebrow: "Tu plan de hoy", label: "Abrir protocolo", screen: "protocol" as const };
function renderCard(data: HomeToday, props: Partial<{ totalDays: number; statusMessage: string; next: typeof nextVitals | typeof openProtocol }> = {}) {
  return render(
    <HomeTodayCard today={data} totalDays={props.totalDays ?? 365} next={props.next ?? nextVitals}
      statusMessage={props.statusMessage} stepsUnavailable={false} {...handlers}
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
    expect(screen.getByText("Día 39 · Semana 6")).toBeTruthy();
    const progress = progressCard();
    expect(progress.textContent).toContain("39 de 365 días · 11% del año");
    fireEvent.click(progress);
    expect(state.navigate).toHaveBeenCalledWith("wellness-year");
  });

  it("deriva semana y porcentaje del total recibido, no de 365 fijo", () => {
    renderCard(today({ day: 10 }), { totalDays: 100 });
    expect(screen.getByText("Día 10 · Semana 2")).toBeTruthy();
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

  it("sin pasos confirmados conserva la acción principal", () => {
    renderCard(today({ steps: null, completedStepIds: undefined }), { next: openProtocol });
    expect(screen.queryByRole("list", { name: "Pasos del protocolo" })).toBeNull();
    fireEvent.click(screen.getByText("Abrir protocolo"));
    expect(handlers.onOpenStep).toHaveBeenCalledWith("protocol");
  });

  it("los pasos reales abren su pantalla y el CTA nombra y abre el siguiente paso", () => {
    renderCard(today());
    const list = screen.getByRole("list", { name: "Pasos del protocolo" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(screen.getByLabelText("Vitales: Siguiente"));
    expect(handlers.onOpenStep).toHaveBeenCalledWith("wellness-vitals");
    handlers.onOpenStep.mockClear();
    expect(screen.queryByText(/^Ahora:/)).toBeNull();
    expect(screen.getByText("Siguiente paso · 2 de 5")).toBeTruthy();
    fireEvent.click(screen.getByText("Signos vitales"));
    expect(handlers.onOpenStep).toHaveBeenCalledWith("wellness-vitals");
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

  it("muestra una línea de metadatos junto al acceso a pendientes", () => {
    renderCard(today());
    const plan = within(screen.getByRole("region", { name: "Tu plan de hoy" }));
    expect(plan.getByText("Día 39 · Semana 6")).toBeTruthy();
    expect(plan.getByLabelText("Te quedan 3: acciones de hoy")).toBeTruthy();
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
    renderCard(today());
    expect(screen.getByText("Day 39 · Week 6")).toBeTruthy();
    expect(screen.getByText("Next step · 2 of 5")).toBeTruthy();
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
    expect(verifiedPlanGoal(owned, ready("2026-11-02"), "acct")).toBe("Definición muscular");
    expect(verifiedPlanGoal(owned, ready("2026-11-02"), "other")).toBeNull();
    expect(verifiedPlanGoal(plan("def"), ready("2026-11-02"), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, ready("2026-10-01"), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, ready(undefined), "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { ...ready("2026-11-02"), stale: true }, "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { kind: "legacy" }, "acct")).toBeNull();
    expect(verifiedPlanGoal(owned, { kind: "locked" }, "acct")).toBeNull();
  });
});
