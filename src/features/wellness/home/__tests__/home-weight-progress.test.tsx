import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionConfig } from "framer-motion";
import type { MetricsHistoryDto } from "../../../../services/program/types";
import { HomeWeightView } from "../HomeWeightPage";
import { buildHomeBodyWeight } from "../useHomeBodyWeight";
import { isMotorWeightProgress, type MotorWeightProgress } from "../motor-weight-api";

vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ navigate: vi.fn(), user: {} }) }));
vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonButton: ({ children, className, onClick, ...rest }: ComponentProps<"button">) =>
    <button type="button" {...{ className, onClick }} aria-expanded={rest["aria-expanded"]}>{children}</button>,
  IonSegment: ({ children, value, onIonChange }: { children: React.ReactNode; value: string; onIonChange: (event: { detail: { value: string } }) => void }) =>
    <div role="tablist" data-value={value} data-change={String(Boolean(onIonChange))}>{children}</div>,
  IonSegmentButton: ({ children, value }: { children: React.ReactNode; value: string }) =>
    <button type="button" role="tab" data-segment={value}>{children}</button>,
}));

const day = (n: number) => new Date(Date.UTC(2026, 9, 26 + n)).toISOString().slice(0, 10);
const entry = (n: number, kg: number, deltaKg: number | null, source: "log" | "clinical" = "log") => ({ date: day(n), day: n, kg, deltaKg, source });

const progress = (over: Partial<MotorWeightProgress> = {}): MotorWeightProgress => ({
  goal: "bajar", startDate: day(1), today: 30, todayDate: day(30), startWeightKg: 82, targetWeightKg: 74, heightCm: 174,
  currentKg: 79.3, lastWeighInDate: day(27), daysSinceWeighIn: 3, changeKg: -2.7, changePct: -3.3, weeklyRateKg: -0.6,
  goalProgressPct: 34, remainingKg: 5.3, weighInsLast30Days: 9, weighInWeeksInARow: 4,
  projectedGoalDay: 200, projectedGoalDate: day(200), bmi: { value: 26.2, category: "over" }, startBmi: { value: 27.1, category: "over" },
  bestWeekDeltaKg: -0.9, bestWeek: 3,
  milestones: [{ pct: 25, reachedOn: day(12) }, { pct: 50, reachedOn: null }, { pct: 75, reachedOn: null }, { pct: 100, reachedOn: null }],
  weeks: [
    { week: 1, from: day(1), avgKg: 81.5, count: 2, deltaKg: null },
    { week: 2, from: day(8), avgKg: 81, count: 2, deltaKg: -0.5 },
    { week: 3, from: day(15), avgKg: 80.1, count: 3, deltaKg: -0.9 },
  ],
  entries: [
    entry(27, 79.3, -0.3), entry(24, 79.6, -0.3), entry(21, 79.9, -0.3), entry(18, 80.2, -0.3),
    entry(15, 80.5, -0.3, "clinical"), entry(12, 80.8, -0.3), entry(9, 81.1, -0.3), entry(6, 81.4, null),
  ],
  plan: [{ day: 1, date: day(1), kg: 82 }, { day: 30, date: day(30), kg: 79.8 }, { day: 365, date: day(365), kg: 72 }],
  ...over,
});

const baseline = () => buildHomeBodyWeight({ kind: "unlinked" },
  { heightCm: 174, metrics: [{ code: "weight", target: null, points: [{ date: day(27), value: 79.3 }, { date: day(24), value: 79.6 }] }] } as unknown as MetricsHistoryDto,
  {}, true);

const mount = (state?: ComponentProps<typeof HomeWeightView>["progress"], extra: Partial<ComponentProps<typeof HomeWeightView>> = {}, weight = baseline()) =>
  within(render(<MotionConfig skipAnimations><HomeWeightView weight={weight} admin={false} onRecord={vi.fn()} progress={state} {...extra} /></MotionConfig>).container);

const withoutHeight = () => buildHomeBodyWeight({ kind: "unlinked" },
  { heightCm: null, metrics: [{ code: "weight", target: null, points: [{ date: day(27), value: 79.3 }, { date: day(24), value: 79.6 }] }] } as unknown as MetricsHistoryDto,
  {}, true);

// Solo el peso inicial del plan (82 kg, meta 74), sin ningún pesaje.
const startOnly = () => ({
  ...buildHomeBodyWeight({ kind: "unlinked" }, undefined, {}, true, false, false, { date: day(1), kg: 82, source: "plan" }),
  target: { lo: 74, hi: 74 },
});
const noWeighIns = (over: Partial<MotorWeightProgress> = {}) => progress({
  entries: [], weeks: [], milestones: [], currentKg: null, lastWeighInDate: null, daysSinceWeighIn: null, changeKg: null, changePct: null,
  weeklyRateKg: null, goalProgressPct: null, remainingKg: null, weighInsLast30Days: 0, weighInWeeksInARow: 0, projectedGoalDay: null,
  projectedGoalDate: null, bestWeekDeltaKg: null, bestWeek: null, bmi: null, startBmi: null, today: 12,
  plan: [{ day: 1, date: day(1), kg: 82 }, { day: 28, date: day(28), kg: 80.9 }, { day: 91, date: day(91), kg: 76.8 }, { day: 182, date: day(182), kg: 73 }], ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 25, 10, 0));
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Peso e IMC con el progreso del motor", () => {
  it("muestra cuatro cifras con su icono: cambio, ritmo, avance y constancia", () => {
    const view = mount({ status: "ready", progress: progress() });
    const stats = view.getByRole("heading", { name: "Tu progreso" }).closest("section")!;
    const tiles = within(stats).getAllByRole("listitem");
    expect(tiles).toHaveLength(4);
    // Dentro de Salud, ionicons perlados del set de marcas (decorativos: el texto de al lado dice lo mismo).
    expect(tiles.map((tile) => tile.querySelector(".hm2-wt-art.ui-module-mark[aria-hidden='true'] ion-icon"))).not.toContain(null);
    expect(tiles.map((tile) => tile.querySelector("img"))).toEqual([null, null, null, null]);
    expect(within(tiles[0]).getByText(/2,7/)).toBeTruthy();
    expect(within(tiles[1]).getByText(/0,6/)).toBeTruthy();
    expect(within(tiles[2]).getByText("34")).toBeTruthy();
    expect(within(tiles[3]).getByText("4")).toBeTruthy();
  });

  it("dibuja el camino, la meta con hitos y fecha estimada, las semanas y el historial", () => {
    const view = mount({ status: "ready", progress: progress() });
    for (const name of ["Tu camino", "Tu meta", "Cambio por semana", "Historial de pesajes"])
      expect(view.getByRole("heading", { name })).toBeTruthy();
    expect(view.getByRole("img", { name: /Gráfico de tu peso/ })).toBeTruthy();
    // Hitos y fecha estimada van dentro de «Tu meta»; la tarjeta «Peso meta» ya no repite lo que dicen las cifras.
    const goal = view.getByRole("heading", { name: "Tu meta" }).closest("section")!;
    expect(within(goal).getByRole("list", { name: "Hitos del camino" })).toBeTruthy();
    expect(within(goal).getByText("Fecha estimada")).toBeTruthy();
    expect(within(goal).getByText("Es una estimación: cambia con tus registros.")).toBeTruthy();
    expect(view.getByText("Por alcanzar", { selector: ".hm2-wt-milestones li:nth-child(2) span" })).toBeTruthy();
    expect(view.queryByRole("heading", { name: "Peso meta" })).toBeNull();
    // Cada semana es una columna con su lectura completa; la mejor lo dice en su nombre.
    expect(view.getByRole("listitem", { name: /Tu semana con más avance/ })).toBeTruthy();
  });

  it("con meta exacta no repite «Peso meta»; un rango del equipo de salud conserva su tarjeta", () => {
    const exact = mount({ status: "ready", progress: progress() }, {}, { ...baseline(), target: { lo: 74, hi: 74 } });
    expect(exact.getByRole("heading", { name: "Tu meta" })).toBeTruthy();
    expect(exact.queryByRole("heading", { name: "Peso meta" })).toBeNull();
    cleanup();
    const range = mount({ status: "ready", progress: progress() }, {}, { ...baseline(), target: { lo: 70, hi: 75 } });
    expect(range.getByRole("heading", { name: "Rango objetivo" })).toBeTruthy();
    expect(range.getByText("70–75 kg")).toBeTruthy();
  });

  it("con la meta alcanzada lo dice y no muestra fecha estimada", () => {
    const view = mount({ status: "ready", progress: progress({ goalProgressPct: 100, remainingKg: 0 }) });
    const goal = view.getByRole("heading", { name: "Tu meta" }).closest("section")!;
    expect(within(goal).getByText("Meta alcanzada")).toBeTruthy();
    expect(within(goal).queryByText("Fecha estimada")).toBeNull();
  });

  it("usa el IMC del motor y recuerda el de inicio", () => {
    const view = mount({ status: "ready", progress: progress() });
    expect(view.getByText("26,2")).toBeTruthy();
    expect(view.getByText("Al comenzar tu plan era 27,1.")).toBeTruthy();
  });

  it("el historial muestra seis pesajes y se amplía con «Ver todos los pesajes»", () => {
    const view = mount({ status: "ready", progress: progress() });
    const history = view.getByRole("heading", { name: "Historial de pesajes" }).closest("section")!;
    expect(history.querySelectorAll(".hm2-wt-history li")).toHaveLength(6);
    fireEvent.click(within(history).getByText("Ver todos los pesajes"));
    expect(history.querySelectorAll(".hm2-wt-history li")).toHaveLength(8);
    expect(within(history).getByText("Ver menos")).toBeTruthy();
    // Un registro del equipo de salud se distingue con su ilustración y un texto solo para lectores de pantalla.
    expect(within(history).getByText("Registrado por tu equipo de salud")).toBeTruthy();
  });

  it("con una semana o más sin pesarse invita a registrar, sin regañar", () => {
    const view = mount({ status: "ready", progress: progress({ daysSinceWeighIn: 9 }) });
    expect(view.getByRole("note").textContent).toContain("Hace 9 días sin pesarte");
    cleanup();
    expect(mount({ status: "ready", progress: progress({ daysSinceWeighIn: 3 }) }).queryByRole("note")).toBeNull();
  });

  it("con pocos datos dice lo que falta en vez de inventar cifras", () => {
    const view = mount({ status: "ready", progress: progress({
      weeklyRateKg: null, milestones: [], projectedGoalDate: null, projectedGoalDay: null, bestWeek: null, bestWeekDeltaKg: null,
      weeks: [], entries: [entry(27, 79.3, null)],
    }) });
    expect(view.getByText("Con 1 semana de pesajes")).toBeTruthy();
    expect(view.getByText(/Se calcula con más pesajes\./)).toBeTruthy();
    expect(view.getByText("Con un registro más verás la línea de tu camino.")).toBeTruthy();
    expect(view.queryByRole("list", { name: "Hitos del camino" })).toBeNull();
    expect(view.queryByRole("heading", { name: "Cambio por semana" })).toBeNull();
  });

  it("sin meta cambia «Avance a tu meta» por el peso inicial y oculta la fecha estimada", () => {
    const view = mount({ status: "ready", progress: progress({ targetWeightKg: null, goalProgressPct: null, remainingKg: null, milestones: [] }) });
    expect(view.getByText("Peso inicial", { selector: ".hm2-wt-stat-label" })).toBeTruthy();
    expect(view.queryByRole("heading", { name: "Tu meta" })).toBeNull();
    expect(view.queryByText("Fecha estimada")).toBeNull();
  });

  it("si el motor no está disponible, deja la vista básica de siempre", () => {
    for (const state of [undefined, { status: "unavailable" as const }, { status: "error" as const }, { status: "loading" as const }]) {
      const view = mount(state);
      expect(view.queryByRole("heading", { name: "Tu progreso" })).toBeNull();
      expect(view.getByRole("heading", { name: "Tus últimos registros" })).toBeTruthy();
      cleanup();
    }
  });

  it("conserva lo último que mostró mientras recarga o si la recarga falla", () => {
    for (const status of ["loading", "error"] as const) {
      const view = mount({ status, progress: progress() });
      expect(view.getByRole("heading", { name: "Tu progreso" })).toBeTruthy();
      cleanup();
    }
  });
});

describe("Solo el peso inicial, sin pesajes", () => {
  it("sin el endpoint igual muestra la ruta con el peso de cada punto y qué se desbloquea", () => {
    const view = mount(undefined, {}, startOnly());
    const route = view.getByRole("heading", { name: "Tu ruta, paso a paso" }).closest("section")!;
    expect(within(route).getByText("80,0 kg")).toBeTruthy();
    expect(within(route).getByText("78,0 kg")).toBeTruthy();
    expect(within(route).getByText("76,0 kg")).toBeTruthy();
    expect(within(route).getByText("74,0 kg")).toBeTruthy();
    expect(view.getByRole("heading", { name: "Qué verás aquí" })).toBeTruthy();
    expect(view.getByText("Aparece con tu primer pesaje en el cierre del día.")).toBeTruthy();
    // La ruta ya dice la meta: no se repite en una tarjeta aparte.
    expect(view.queryByText("Peso meta")).toBeNull();
    expect(view.queryByText("En 1 mes")).toBeNull();
    expect(view.queryByRole("heading", { name: "Tu progreso" })).toBeNull();
  });

  it("con el endpoint suma lo que el plan espera, sin pasarse de la meta", () => {
    const view = mount({ status: "ready", progress: noWeighIns() }, {}, startOnly());
    const expects = view.getByRole("heading", { name: "Lo que tu plan espera" }).closest("section")!;
    expect(within(expects).getByText("En 1 mes")).toBeTruthy();
    expect(within(expects).getByText("80,9 kg")).toBeTruthy();
    expect(within(expects).getByText("En 3 meses")).toBeTruthy();
    // 73 kg ya sería pasar la meta de 74: esa fila no se muestra.
    expect(within(expects).queryByText("En 6 meses")).toBeNull();
    expect(within(expects).getByText("Es la referencia de tu plan, no una promesa: tu ritmo real puede variar.")).toBeTruthy();
  });

  it("con pesajes ya no aparece: pasa a las secciones de progreso", () => {
    const view = mount({ status: "ready", progress: progress() });
    expect(view.queryByRole("heading", { name: "Tu ruta, paso a paso" })).toBeNull();
    expect(view.queryByRole("heading", { name: "Qué verás aquí" })).toBeNull();
    expect(view.getByRole("heading", { name: "Tu progreso" })).toBeTruthy();
  });
});

describe("Talla: viene del cuestionario y aquí solo se muestra", () => {
  it("sin talla no pide escribirla ni muestra ningún aviso", () => {
    const view = mount(undefined, {}, withoutHeight());
    expect(view.queryByText(/Falta tu talla/)).toBeNull();
    expect(view.queryByRole("textbox")).toBeNull();
    expect(view.queryByRole("button", { name: /talla/i })).toBeNull();
  });

  it("con talla (del plan o del registro clínico) la muestra con candado y sin forma de editarla", () => {
    const view = mount({ status: "ready", progress: progress() });
    const fixed = view.getByText("Talla 1,74 m").closest(".hm2-wt-height-fixed")!;
    expect(fixed.querySelector("ion-icon")).toBeTruthy();
    expect(view.getByText("No se puede cambiar.")).toBeTruthy();
    expect(view.queryByRole("textbox")).toBeNull();
    expect(view.queryByRole("button", { name: /talla/i })).toBeNull();
  });

  it("la talla del motor completa el IMC aunque el historial clínico no la traiga", () => {
    const view = mount({ status: "ready", progress: progress({ heightCm: 170, bmi: { value: 27.4, category: "over" } }) }, {}, withoutHeight());
    expect(view.queryByText(/Falta tu talla/)).toBeNull();
    expect(view.getByText("27,4")).toBeTruthy();
    expect(view.getByText("Talla 1,70 m")).toBeTruthy();
  });
});

describe("isMotorWeightProgress", () => {
  it("acepta la respuesta del motor y rechaza formas rotas", () => {
    expect(isMotorWeightProgress(progress())).toBe(true);
    expect(isMotorWeightProgress(null)).toBe(false);
    expect(isMotorWeightProgress({ ...progress(), startDate: "hoy" })).toBe(false);
    expect(isMotorWeightProgress({ ...progress(), entries: [{ date: "2026-11-01", kg: "80" }] } as unknown as MotorWeightProgress)).toBe(false);
    expect(isMotorWeightProgress({ ...progress(), plan: undefined } as unknown as MotorWeightProgress)).toBe(false);
    expect(isMotorWeightProgress({ ...progress(), projectedGoalDate: "pronto" })).toBe(false);
  });
});
