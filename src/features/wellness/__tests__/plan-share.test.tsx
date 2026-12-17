import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { isMotorUpcomingPlan, type MotorExerciseSession } from "../calendar/motor-plan-api";
import { buildMotorDietDay } from "../nutrition/diet-plan";
import { motorShareExercise, planShareText, sharePlanText, type ShareDay } from "../nutrition/plan-share";
import type { NutritionFormat } from "../nutrition/nutrition-format";

const nativeShare = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/share", () => ({ Share: { share: nativeShare } }));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, disabled, onClick, ...rest }: { children?: ReactNode; disabled?: boolean; onClick?: () => void }) => (
    <button type="button" disabled={disabled} onClick={onClick} data-vita-block={(rest as Record<string, string>)["data-vita-block"]}>
      {children}
    </button>
  ),
  IonSegment: ({ children, onIonChange, ...rest }: { children: ReactNode; onIonChange: (event: { detail: { value: string } }) => void }) => (
    <div role="tablist" data-vita-block={(rest as Record<string, string>)["data-vita-block"]}
      onClick={(event) => {
        const value = (event.target as HTMLElement).closest("[data-value]")?.getAttribute("data-value");
        if (value) onIonChange({ detail: { value } });
      }}>
      {children}
    </div>
  ),
  IonSegmentButton: ({ children, value }: { children: ReactNode; value: string }) => (
    <button type="button" role="tab" data-value={value}>{children}</button>
  ),
  IonIcon: () => <span />,
  IonSpinner: () => <span>…</span>,
}));

const { PlanShareCard } = await import("../nutrition/components/PlanShareCard");

const fmt = {
  t: (key: string, params: Record<string, string> = {}) => key.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? name),
  lang: "es",
  locale: "es-CO",
  format: (value: number) => String(value),
  energy: (value: number) => `${Math.round(value)} kcal`,
  grams: (value: number) => `${value} g`,
  ml: (value: number) => `${value} ml`,
  macros: () => "",
} as unknown as NutritionFormat;

const text = (es: string) => ({ es, en: es });
const dish = (id: number, food: string, kcal: number) => ({
  id, items: [{ food, name: text(food), grams: 120 }], totals: { kcal, protein: 20, carbs: 30, fat: 10 },
});
const menu = {
  vegetarian: false, dairyFree: false, simplified: false, totals: { kcal: 1600, protein: 80, carbs: 120, fat: 40 },
  meals: (["breakfast", "lunch", "snack", "dinner"] as const).map((id) => ({
    id, name: text(id), targetKcal: 400, options: [dish(1, `${id}-a`, 400), dish(2, `${id}-b`, 410)],
  })),
};
const session = {
  type: "F", name: text("Fuerza básica"), week: 1, level: 1, minutes: 25, deload: false,
  phase: { name: text("Fase 1"), level: 1 },
  items: [{ id: "squat", minutes: 10, lowImpact: true, description: text(""), strength: null,
    guide: { es: { n: "Sentadilla", s: [], b: "", m: "", e: "", h: "" }, en: { n: "Squat", s: [], b: "", m: "", e: "", h: "" } } }],
  nextUnlocks: [],
} as MotorExerciseSession;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Texto del plan (AWA-249)", () => {
  it("lista fecha, cuatro comidas con alimentos y gramos, kcal y ejercicio, aplicando el plato elegido", () => {
    const meals = buildMotorDietDay(menu, 1620, { lunch: 2 })!.meals;
    const days: ShareDay[] = [
      { date: "2026-12-16", meals, exercise: motorShareExercise("active", session) },
      { date: "2026-12-17", meals, exercise: motorShareExercise("paused", session) },
    ];
    const value = planShareText(days, "week", fmt);
    expect(value).toContain("Mi plan de la semana");
    expect(value).toContain("los días siguientes son una proyección");
    expect(value).toContain("16/12/2026 (hoy)");
    expect(value).toContain("17/12/2026");
    expect(value).toContain("Desayuno · 400 kcal\n  breakfast-a 120 g");
    expect(value).toContain("Almuerzo · 410 kcal\n  lunch-b 120 g");
    expect(value).toContain("Total del día: 1610 kcal");
    expect(value).toContain("Ejercicio: Fuerza básica · 25 min");
    expect(value).toContain("  - Sentadilla · 10 min");
    expect(value).toContain("Ejercicio: plan en pausa");
    expect(value).toContain("solo informativo");
  });

  it("cada alimento lleva la misma porción que la pantalla: unidades o gramos de 5 en 5", () => {
    const breakfast = {
      id: 1,
      items: [
        { food: "oats", name: text("Avena en hojuelas"), grams: 36 },
        { food: "chia", name: text("Semillas de chía"), grams: 29 },
        { food: "oil", name: text("Aceite de oliva"), grams: 14 },
        { food: "egg", name: text("Huevo"), grams: 100 },
      ],
      totals: { kcal: 400, protein: 20, carbs: 30, fat: 10 },
    };
    const meals = buildMotorDietDay({
      ...menu,
      meals: menu.meals.map((meal) => (meal.id === "breakfast" ? { ...meal, options: [breakfast] } : meal)),
    }, 1600, {})!.meals;
    const value = planShareText([{ date: "2026-12-16", meals }], "today", fmt);
    expect(value).toContain("Desayuno · 400 kcal\n  Avena en hojuelas 35 g, Semillas de chía 30 g, Aceite de oliva 15 g, Huevo 2 huevos");
    expect(value).not.toMatch(/\b(36|29|14|100) g\b/);
  });

  it("AWA-241: semana con rango, promedio diario y proteína por día", () => {
    const meals = buildMotorDietDay(menu, 1600, {})!.meals;
    const days: ShareDay[] = ["2026-12-16", "2026-12-17"].map((date) => ({ date, meals }));
    const value = planShareText(days, "week", fmt);
    expect(value).toContain("16/12/2026 – 17/12/2026 · 2 días");
    expect(value).toContain("Promedio por día: 1600 kcal · 80 g proteína");
    expect(value).toContain("Total del día: 1600 kcal · 80 g proteína");
    expect(value).not.toContain("Semana 1");
  });

  it("AWA-241: el mes se agrupa por semanas sin omitir días", () => {
    const meals = buildMotorDietDay(menu, 1600, {})!.meals;
    const days: ShareDay[] = Array.from({ length: 30 }, (_, index) => ({
      date: `2027-01-${String(index + 1).padStart(2, "0")}`, meals,
    }));
    const value = planShareText(days, "month", fmt);
    expect(value).toContain("— Semana 1 · 01/01/2027 – 07/01/2027 —");
    expect(value).toContain("— Semana 5 · 29/01/2027 – 30/01/2027 —");
    expect(value.match(/Total del día:/g)).toHaveLength(30);
  });

  it("hoy no lleva aviso de proyección; un día sin menú lo dice en vez de omitirlo", () => {
    const value = planShareText([{ date: "2026-12-16", meals: null }], "today", fmt);
    expect(value).not.toContain("proyección");
    expect(value).toContain("Menú no disponible para este día.");
    expect(value).not.toContain("Ejercicio");
  });

  it("si el plan termina antes del periodo, lo dice", () => {
    expect(planShareText([{ date: "2026-12-16", meals: null }], "month", fmt, { endsEarly: true }))
      .toContain("Tu plan termina antes del final de este periodo");
  });

  it("distingue sesión, descanso, pausa y catálogo no disponible", () => {
    expect(motorShareExercise("active", null)).toEqual({ kind: "unavailable" });
    expect(motorShareExercise("paused", null)).toEqual({ kind: "paused" });
    expect(motorShareExercise("active", { ...session, items: [] })).toEqual({ kind: "rest" });
    expect(motorShareExercise("maint", session)).toMatchObject({ kind: "session", minutes: 25 });
  });
});

describe("Días siguientes del motor", () => {
  const current = { today: 30, todayLocalDate: "2026-12-30" };
  const day = (offset: number) => ({
    day: 30 + offset, date: ["2026-12-31", "2027-01-01", "2027-01-02"][offset - 1], state: "active" as const,
    nutrition: { kcal: 1600, proteinG: 80, carbsG: 120, fatG: 40, fiberG: 25, waterMl: 2000 },
  });

  it("acepta solo el periodo completo, consecutivo y del mismo «hoy»", () => {
    const plan = { ...current, days: [day(1), day(2), day(3)] };
    expect(isMotorUpcomingPlan(plan, 3, current)).toBe(true);
    expect(isMotorUpcomingPlan({ ...plan, days: [day(1), day(2)] }, 3, current)).toBe(false);
    expect(isMotorUpcomingPlan({ ...plan, days: [day(1), day(3), day(2)] }, 3, current)).toBe(false);
    expect(isMotorUpcomingPlan({ ...plan, todayLocalDate: "2026-12-29" }, 3, current)).toBe(false);
    expect(isMotorUpcomingPlan(null, 3, current)).toBe(false);
  });

  it("al final del plan acepta menos días (el periodo llega hasta el último día)", () => {
    const end = { today: 363, todayLocalDate: "2026-12-30" };
    const days = [1, 2].map((offset) => ({ ...day(offset), day: 363 + offset }));
    expect(isMotorUpcomingPlan({ ...end, days }, 6, end)).toBe(true);
    expect(isMotorUpcomingPlan({ ...end, days: days.slice(0, 1) }, 6, end)).toBe(false);
  });
});

describe("Compartir", () => {
  it("usa la hoja nativa y trata cancelar como no error", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    const share = nativeShare.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Share canceled"));
    expect(await sharePlanText("Plan", "texto")).toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Plan", text: "texto", dialogTitle: "Plan" });
    expect(await sharePlanText("Plan", "texto")).toBe("cancelled");
  });

  it("sin hoja de compartir copia el texto", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await sharePlanText("Plan", "texto")).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("texto");
  });
});

describe("Tarjeta «Compartir plan»", () => {
  const today: ShareDay = { date: "2026-12-16", meals: buildMotorDietDay(menu, 1600, {})!.meals };

  it("bloquea a Vita y, si fallan los próximos días, lo dice y deja compartir hoy", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    const navShare = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share: navShare });
    const onShared = vi.fn();
    const load = vi.fn().mockRejectedValue(new Error("404"));
    render(<PlanShareCard today={today} loadFollowing={load} onShared={onShared} fmt={fmt} />);
    const card = screen.getByRole("region", { name: "Compartir plan" });
    expect(card.getAttribute("data-vita-block")).toBe("true");
    for (const button of card.querySelectorAll("button:not([role=tab])")) expect(button.getAttribute("data-vita-block")).toBe("true");

    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: "Semana" })); });
    expect(load).toHaveBeenCalledWith(6, expect.any(AbortSignal));
    expect(screen.getByRole("alert").textContent).toMatch(/No pudimos traer los próximos días/);
    const share = screen.getAllByText("Compartir plan").find((node) => node.closest("button"))!.closest("button")!;
    expect(share.disabled).toBe(true);

    fireEvent.click(screen.getByText("Compartir solo hoy"));
    expect(share.disabled).toBe(false);
    await act(async () => { fireEvent.click(share); });
    expect(navShare).toHaveBeenCalledOnce();
    expect(navShare.mock.calls[0][0].text).toContain("Mi plan de hoy");
    expect(onShared).not.toHaveBeenCalled();
  });

  it("AWA-241: resume lo que se envía y muestra el mensaje exacto antes de compartir", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    const navShare = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share: navShare });
    const following = [{ date: "2026-12-17", meals: today.meals }];
    render(<PlanShareCard today={today} loadFollowing={vi.fn().mockResolvedValue({ days: following })}
      onShared={vi.fn()} fmt={fmt} />);
    expect(screen.getByText("1 día · 4 comidas · 1600 kcal por día")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: "Semana" })); });
    expect(screen.getByText("2 días · 8 comidas · 1600 kcal por día")).toBeTruthy();
    fireEvent.click(screen.getByText("Ver el mensaje"));
    const preview = screen.getByLabelText("Mensaje que se compartirá");
    const share = screen.getAllByText("Compartir plan").find((node) => node.closest("button"))!.closest("button")!;
    await act(async () => { fireEvent.click(share); });
    expect(navShare.mock.calls[0][0].text).toBe(preview.textContent);
  });

  it("solo con el plan del equipo encima aclara que comparte el menú de Hoy", () => {
    const note = "Comparte el menú del día de la pestaña Hoy, no el plan de tu equipo.";
    const view = render(<PlanShareCard today={today} loadFollowing={vi.fn()} onShared={vi.fn()} fmt={fmt} />);
    expect(screen.queryByText(note)).toBeNull();
    view.unmount();
    render(<PlanShareCard today={today} loadFollowing={vi.fn()} onShared={vi.fn()} fmt={fmt} menuFromToday />);
    expect(screen.getByText(note)).toBeTruthy();
  });

  it("el mes se prepara al elegirlo y comparte hoy + 29 días como proyección", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    const navShare = vi.fn().mockRejectedValue(new DOMException("Dismissed", "AbortError"));
    vi.stubGlobal("navigator", { share: navShare });
    const onShared = vi.fn();
    const following = Array.from({ length: 29 }, (_, index) => ({
      date: `2027-01-${String(index + 1).padStart(2, "0")}`, meals: today.meals,
    }));
    const load = vi.fn().mockResolvedValue({ days: following });
    render(<PlanShareCard today={today} loadFollowing={load} onShared={onShared} fmt={fmt} />);
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: "Mes" })); });
    expect(load).toHaveBeenCalledWith(29, expect.any(AbortSignal));
    const share = screen.getAllByText("Compartir plan").find((node) => node.closest("button"))!.closest("button")!;
    await act(async () => { fireEvent.click(share); });
    const shared = navShare.mock.calls[0][0].text as string;
    expect(shared).toContain("Mi plan del mes");
    expect(shared).toContain("proyección");
    expect(shared).toContain("29/01/2027");
    // Cancelar la hoja no muestra error.
    expect(onShared).not.toHaveBeenCalled();
  });
});
