import type { ComponentProps, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isEffectInsights, isSupplementInsights, type EffectInsights, type SupplementInsights } from "../../../../utils/medicationInsightsApi";
import { SupplementInsights as SupplementInsightsView } from "../../supplements/SupplementInsights";
import { SymptomHistory, SymptomOverview } from "../SymptomInsights";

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

describe("Resumen de síntomas", () => {
  it("muestra los reportes de 30 días, la tendencia y el estado de cada reporte", () => {
    render(<SymptomOverview state={state(effects())} />);
    expect(screen.getByRole("heading", { name: "Tus reportes" })).toBeTruthy();
    expect(screen.getByText("reportes en 30 días")).toBeTruthy();
    expect(screen.getByText("Más que antes")).toBeTruthy();
    expect(screen.getByText("Más reportes que en las 2 semanas anteriores")).toBeTruthy();
    const states = within(screen.getByRole("list", { name: "Estado de tus reportes" }));
    expect(states.getByText("1 enviados")).toBeTruthy();
    expect(states.getByText("2 en seguimiento")).toBeTruthy();
    expect(states.getByText("3 resueltos")).toBeTruthy();
  });

  it("sin reportes invita a registrar el primero", () => {
    render(<SymptomOverview state={state(effects({ total: 0, last30Days: 0, trend: null, daysSinceLast: null, open: 0, followUp: 0, resolved: 0 }))} />);
    expect(screen.getByRole("heading", { name: "Aún no tienes reportes" })).toBeTruthy();
    expect(screen.queryByText("reportes en 30 días")).toBeNull();
  });

  it("cargando muestra esqueleto y sin datos no estorba al formulario", () => {
    const { rerender, container } = render(<SymptomOverview state={state<EffectInsights>(undefined, { isLoading: true })} />);
    expect(screen.getAllByTestId("skeleton").length).toBeGreaterThan(0);
    rerender(<SymptomOverview state={state<EffectInsights>(undefined, { isError: true })} />);
    expect(container.textContent).toBe("");
  });
});

describe("Historial de síntomas", () => {
  it("agrupa recientes, frecuentes y semanas en pestañas; abre en los recientes con la nota del equipo", () => {
    render(<SymptomHistory state={state(effects())} />);
    expect(screen.getByRole("heading", { name: "Tu historial" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Recientes", "Frecuentes", "Por semana"]);
    expect(screen.getByRole("region", { name: "Recientes" })).toBeTruthy();
    expect(screen.getByText("En seguimiento")).toBeTruthy();
    expect(screen.getByText("Toma agua en pequeños sorbos")).toBeTruthy();
    expect(screen.queryByText("3 veces")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Frecuentes" }));
    expect(screen.getByRole("list", { name: "Lo que más reportas" })).toBeTruthy();
    expect(screen.getByText("3 veces")).toBeTruthy();
    expect(screen.getByText("1 vez")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cerca de tus tratamientos" })).toBeTruthy();
    // Junto a los tratamientos siempre va el aviso de que no indica la causa.
    expect(screen.getByText("Elegirlo al reportar no significa que sea la causa.")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Por semana" }));
    expect(screen.getByLabelText(/Semana del .*: 3 reportes, intensidad máxima moderado/)).toBeTruthy();
    expect(screen.getByLabelText(/Semana del .*: sin reportes/)).toBeTruthy();
  });

  it("oculta las pestañas sin datos", () => {
    render(<SymptomHistory state={state(effects({ topSymptoms: [], treatments: [], weeks: [{ from: "2026-12-14", count: 0, avgLevel: null, peak: null }] }))} />);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("region", { name: "Recientes" })).toBeTruthy();
  });

  it("sin reportes no muestra nada y con error ofrece reintentar", () => {
    const { container, rerender } = render(<SymptomHistory state={state(effects({ total: 0 }))} />);
    expect(container.textContent).toBe("");
    const refetch = vi.fn();
    rerender(<SymptomHistory state={state<EffectInsights>(undefined, { isError: true, refetch })} />);
    expect(screen.getByText("No pudimos cargar tu historial de reportes.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("no promete diagnóstico", () => {
    render(<SymptomHistory state={state(effects())} />);
    expect(screen.getByText(/No es un diagnóstico/)).toBeTruthy();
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
