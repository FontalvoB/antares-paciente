import type { ComponentProps, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isEffectInsights, isSupplementInsights, type EffectInsights, type SupplementInsights } from "../../../../utils/medicationInsightsApi";
import { SupplementInsights as SupplementInsightsView } from "../../supplements/SupplementInsights";
import { SymptomMonth, SymptomReports } from "../SymptomInsights";

vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    params ? key.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? "") : key;
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("@ionic/react", () => ({
  IonIcon: () => null,
  IonSkeletonText: () => <span data-testid="skeleton" />,
  IonButton: ({ children, onClick }: ComponentProps<"button"> & { children?: ReactNode }) =>
    <button type="button" onClick={onClick}>{children}</button>,
  // El segmento real cambia con ionChange; aquí un clic en la pestaña lo emite.
  IonSegment: ({ children, value, onIonChange }: { children: ReactNode; value: string; onIonChange: (event: { detail: { value: string } }) => void }) => (
    <div role="tablist" data-value={value} onClick={(event) => {
      const tab = (event.target as HTMLElement).closest("[data-segment]")?.getAttribute("data-segment");
      if (tab) onIonChange({ detail: { value: tab } });
    }}>{children}</div>
  ),
  IonSegmentButton: ({ children, value }: { children: ReactNode; value: string }) =>
    <button type="button" role="tab" data-segment={value}>{children}</button>,
}));

afterEach(() => cleanup());

const effects = (patch: Partial<EffectInsights> = {}): EffectInsights => ({
  today: "2026-12-15", total: 6, last30Days: 4, open: 1, followUp: 2, resolved: 3,
  lastReportAt: "2026-12-13T10:00:00Z", daysSinceLast: 2, trend: "more", last14Days: 3, previous14Days: 1,
  severityLast30Days: { mild: 2, moderate: 1, severe: 1 },
  topSymptoms: [
    { symptom: "Náuseas", count: 3, lastSeverity: "mild", peakSeverity: "moderate", lastAt: "2026-12-13T10:00:00Z" },
    { symptom: "Mareo", count: 1, lastSeverity: "severe", peakSeverity: "severe", lastAt: "2026-12-01T10:00:00Z" },
  ],
  weeks: [
    { from: "2026-12-07", count: 3, avgLevel: 1.7, peak: "moderate" },
    { from: "2026-12-14", count: 0, avgLevel: null, peak: null },
  ],
  treatments: [{ treatmentId: "t1", name: "Semaglutida", count: 2 }],
  recent: [
    { id: "r1", symptom: "Náuseas", severity: "mild", status: "follow_up", occurredAt: "2026-12-13T10:00:00Z",
      treatmentName: "Semaglutida", followUps: 1, teamNote: "Toma agua en pequeños sorbos", teamNoteAt: "2026-12-14T10:00:00Z" },
    { id: "r2", symptom: "Mareo", severity: "severe", status: "open", occurredAt: "2026-12-01T10:00:00Z",
      treatmentName: null, followUps: 0, teamNote: null, teamNoteAt: null },
  ],
  truncated: false,
  ...patch,
});

const supplements = (patch: Partial<SupplementInsights> = {}): SupplementInsights => ({
  today: "2026-12-15", activeCount: 2,
  last7Days: { taken: 6, omitted: 1, unrecorded: 0, percent: 86 },
  last28Days: { taken: 20, omitted: 4, unrecorded: 3, percent: 83 },
  currentStreak: 3, bestStreak: 9, onTimePercent: 75, todayScheduled: 2, todayTaken: 1,
  days: [
    { date: "2026-12-13", scheduled: 2, due: 2, taken: 2, omitted: 0, unrecorded: 0, state: "taken" },
    { date: "2026-12-14", scheduled: 2, due: 2, taken: 1, omitted: 1, unrecorded: 0, state: "partial" },
    { date: "2026-12-15", scheduled: 2, due: 1, taken: 1, omitted: 0, unrecorded: 0, state: "today" },
  ],
  supplements: [
    { treatmentId: "s1", name: "Vitamina D", unit: "UI", dosage: 1000, taken: 12, omitted: 2, percent: 86,
      lastTakenAt: "2026-12-14T08:00:00Z", todayScheduled: 1, todayTaken: 1, tracked: true, daysRemaining: 4,
      expiresOn: "2027-03-01", lowStock: true },
    { treatmentId: "s2", name: "Omega 3", unit: "mg", dosage: 500, taken: 0, omitted: 0, percent: null,
      lastTakenAt: null, todayScheduled: 1, todayTaken: 0, tracked: false, daysRemaining: null, expiresOn: null, lowStock: false },
  ],
  ...patch,
});

const state = <T,>(data?: T, patch: Partial<{ isLoading: boolean; isError: boolean; refetch: () => unknown }> = {}) =>
  ({ data, isLoading: false, isError: false, refetch: vi.fn(), ...patch });

const month = { from: "2026-12-01", reports: 4, days: 3, severe: 1, topSymptoms: ["Tos", "Fiebre", "Mareo"], previousReports: 2 };

describe("Resumen del mes (encabezado de Reportes)", () => {
  it("cuatro cifras chicas, la comparación, lo más frecuente y el estado de los reportes", () => {
    render(<SymptomMonth data={effects({ month })} />);
    expect(screen.getByRole("heading", { level: 2, name: /^Tu mes de diciembre$/i })).toBeTruthy();
    const cells = screen.getAllByRole("listitem").slice(0, 4).map((cell) => cell.textContent);
    expect(cells).toEqual(["4Reportes", "3Días con síntomas", "1Intenso", "Hace 2 díasÚltimo"]);
    expect(screen.getByText("Más que el mes pasado a esta altura")).toBeTruthy();
    // Solo dos para que quepa en una línea.
    expect(screen.getByText("Lo más frecuente: Tos, Fiebre")).toBeTruthy();
    const states = within(screen.getByRole("list", { name: "Estado de tus reportes" }));
    expect(states.getByText("1 enviados")).toBeTruthy();
    expect(states.getByText("2 en seguimiento")).toBeTruthy();
    expect(states.getByText("3 resueltos")).toBeTruthy();
  });

  it("sin el mes del servidor usa los 30 días y la tendencia de dos semanas", () => {
    render(<SymptomMonth data={effects()} />);
    expect(screen.getByRole("heading", { name: "Tus reportes" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").slice(0, 3).map((cell) => cell.textContent))
      .toEqual(["4En 30 días", "6En total", "Hace 2 díasÚltimo"]);
    expect(screen.getByText("Más reportes que en las 2 semanas anteriores")).toBeTruthy();
    expect(screen.getByText("Lo más frecuente: Náuseas, Mareo")).toBeTruthy();
  });

  it("un mes sin reportes también cae a los 30 días", () => {
    render(<SymptomMonth data={effects({ month: { ...month, reports: 0 } })} />);
    expect(screen.getByRole("heading", { name: "Tus reportes" })).toBeTruthy();
  });
});

describe("Pestaña Reportes de síntomas", () => {
  const onRegister = vi.fn();
  it("el resumen va arriba y después las gráficas y los reportes, cada uno con su título", () => {
    render(<SymptomReports state={state(effects({ month }))} onRegister={onRegister} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent))
      .toEqual(["Tu mes de diciembre", "Por semana", "Lo que más reportas", "Recientes"]);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("3 reportes en las últimas 2 semanas")).toBeTruthy();
    expect(screen.getByLabelText(/Semana del .*: 3 reportes, intensidad máxima moderado/)).toBeTruthy();
    expect(screen.getByLabelText(/Semana del .*: sin reportes/)).toBeTruthy();
    expect(screen.getByText("Esta semana")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Color de cada barra: la intensidad más fuerte de la semana" })).toBeTruthy();
    expect(screen.getByText("3 veces")).toBeTruthy();
    expect(screen.getByText("1 vez")).toBeTruthy();
    expect(screen.getByText("La barra muestra en cuántos de tus 6 reportes aparece.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cerca de tus tratamientos" })).toBeTruthy();
    // Junto a los tratamientos siempre va el aviso de que no indica la causa.
    expect(screen.getByText("Elegirlo al reportar no significa que sea la causa.")).toBeTruthy();
    expect(screen.getByText("En seguimiento")).toBeTruthy();
    expect(screen.getByText("Toma agua en pequeños sorbos")).toBeTruthy();
    expect(screen.getByText(/No es un diagnóstico/)).toBeTruthy();
  });

  it("muestra cuatro recientes y «Ver todos» abre el resto", () => {
    const base = effects().recent[1];
    const recent = Array.from({ length: 6 }, (_, index) => ({ ...base, id: `r${index}`, symptom: `Síntoma ${index}` }));
    render(<SymptomReports state={state(effects({ recent }))} onRegister={onRegister} />);
    expect(screen.queryByText("Síntoma 4")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver todos (6)" }));
    expect(screen.getByText("Síntoma 5")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ver todos/ })).toBeNull();
  });

  it("oculta las secciones sin datos", () => {
    render(<SymptomReports onRegister={onRegister}
      state={state(effects({ topSymptoms: [], treatments: [], weeks: [{ from: "2026-12-14", count: 0, avgLevel: null, peak: null }] }))} />);
    expect(screen.queryByRole("heading", { name: "Por semana" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Lo que más reportas" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Recientes" })).toBeTruthy();
  });

  it("sin reportes invita a registrar el primero y lleva a Registrar", () => {
    onRegister.mockReset();
    render(<SymptomReports state={state(effects({ total: 0 }))} onRegister={onRegister} />);
    expect(screen.getByRole("heading", { name: "Aún no tienes reportes" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Registrar un síntoma" }));
    expect(onRegister).toHaveBeenCalledTimes(1);
  });

  it("cargando muestra esqueleto y con error ofrece reintentar", () => {
    const refetch = vi.fn();
    const { rerender } = render(<SymptomReports state={state<EffectInsights>(undefined, { isLoading: true })} onRegister={onRegister} />);
    expect(screen.getAllByTestId("skeleton").length).toBeGreaterThan(0);
    rerender(<SymptomReports state={state<EffectInsights>(undefined, { isError: true, refetch })} onRegister={onRegister} />);
    expect(screen.getByText("No pudimos cargar tu historial de reportes.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("Avance de suplementos", () => {
  it("muestra racha, porcentaje, tomas sin registrar y calendario con estados accesibles", () => {
    render(<SupplementInsightsView state={state(supplements())} />);
    expect(screen.getByText("Racha actual")).toBeTruthy();
    expect(screen.getByText("Tu mejor: 9")).toBeTruthy();
    expect(screen.getByText("3 tomas sin registrar no cuentan como omitidas.")).toBeTruthy();
    const days = within(screen.getByRole("list", { name: "Tomas de los últimos 28 días" })).getAllByRole("listitem");
    expect(days).toHaveLength(3);
    expect(days[0].getAttribute("aria-label")).toMatch(/: Tomado$/);
    expect(days[1].getAttribute("aria-label")).toMatch(/: Tomado en parte$/);
  });

  it("avisa de poca existencia y no inventa porcentaje sin tomas", () => {
    render(<SupplementInsightsView state={state(supplements())} />);
    expect(screen.getByText(/Alcanza para 4 días/)).toBeTruthy();
    expect(screen.getByText("Sin tomas registradas")).toBeTruthy();
    expect(screen.getByText("Cuando quede poco, repón tus existencias desde Medicamentos.")).toBeTruthy();
  });

  it("sin suplementos activos no se muestra; con error ofrece reintentar", () => {
    const { container, rerender } = render(<SupplementInsightsView state={state(supplements({ activeCount: 0 }))} />);
    expect(container.textContent).toBe("");
    const refetch = vi.fn();
    rerender(<SupplementInsightsView state={state<SupplementInsights>(undefined, { isError: true, refetch })} />);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("Validación de los resúmenes", () => {
  it("acepta la forma completa y rechaza lo que no es resumen", () => {
    expect(isEffectInsights(effects())).toBe(true);
    expect(isSupplementInsights(supplements())).toBe(true);
    expect(isEffectInsights(null)).toBe(false);
    expect(isEffectInsights({ ...effects(), weeks: "no" } as unknown as EffectInsights)).toBe(false);
    expect(isEffectInsights({ ...effects(), today: "15/12/2026" })).toBe(false);
    expect(isSupplementInsights({ ...supplements(), days: [{ date: "x" }] } as unknown as SupplementInsights)).toBe(false);
    expect(isSupplementInsights({ ...supplements(), onTimePercent: undefined } as unknown as SupplementInsights)).toBe(false);
  });
});
