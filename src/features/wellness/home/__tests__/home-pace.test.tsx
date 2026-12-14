import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatPlanDate, homePaceEntry } from "../home-pace";
import type { MotorPaceReview } from "../motor-pace-api";

const change = vi.hoisted(() => vi.fn());

vi.mock("../../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (text: string, params: Record<string, string> = {}) => text.replace(/\{(\w+)\}/g, (_, key) => params[key]),
  }),
}));
vi.mock("../motor-pace-api", async (original) => ({
  ...(await original<typeof import("../motor-pace-api")>()),
  changeMotorPace: change,
}));
vi.mock("../HomeActionSheet", () => ({
  HomeActionSheet: ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section>,
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, ...props }: Record<string, unknown> & { children?: ReactNode }) => {
    const { expand: _expand, fill: _fill, size: _size, ...rest } = props;
    return <button type="button" {...(rest as object)}>{children}</button>;
  },
  IonCheckbox: ({ children, checked, disabled, onIonChange }: {
    children: ReactNode; checked: boolean; disabled?: boolean;
    onIonChange: (event: { detail: { checked: boolean } }) => void;
  }) => (
    <label>
      <input type="checkbox" checked={checked} disabled={disabled}
        onChange={(event) => onIonChange({ detail: { checked: event.target.checked } })} />
      {children}
    </label>
  ),
  IonAlert: () => null,
  IonIcon: () => <span />,
  IonSkeletonText: () => <span />,
  IonSpinner: () => <span>…</span>,
}));

const { HomePaceSheet } = await import("../HomePaceSheet");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  change.mockReset();
});

const option = (pace: "s" | "m" | "max", kcal: number, goalDate: string | null) =>
  ({ pace, kcal, goalDay: goalDate ? 300 : null, goalDate, endWeightKg: 74 });
function review(patch: Partial<MotorPaceReview> = {}): MotorPaceReview {
  return {
    goal: "bajar", ver: 3, today: 30, fromDay: 31, fromDate: "2026-12-15", floorKcal: 1200,
    current: option("s", 1870, null), faster: option("m", 1760, "2027-10-23"), fasterBlockers: [],
    fasterAvailableDay: null, fasterAvailableDate: null, slower: null, slowerBlockers: ["min_pace"],
    accelerationsUsed: 0, accelerationsLimit: 2, ...patch,
  };
}

function renderSheet(value = review(), handlers: { onLogWeight?: () => void; onClose?: () => void } = {}) {
  return render(<HomePaceSheet open owner="user-1" state={{ status: "ready", review: value }} onRetry={vi.fn()}
    onClose={handlers.onClose ?? vi.fn()} onDidDismiss={vi.fn()} onLogWeight={handlers.onLogWeight ?? vi.fn()} />);
}

describe("Entrada de Acelerar en Inicio", () => {
  it("ofrece acelerar solo cuando el plan no tiene bloqueos", () => {
    expect(homePaceEntry(review())).toEqual({ kind: "ready", pace: "s" });
    expect(homePaceEntry(undefined)).toEqual({ kind: "hidden" });
  });

  it("se oculta cuando el objetivo o la fase no admiten cambiar de ritmo", () => {
    for (const code of ["goal", "no_target", "maintain", "plan_ending"] as const) {
      expect(homePaceEntry(review({ fasterBlockers: [code, "weigh_in"] })).kind).toBe("hidden");
    }
  });

  it("dice desde cuándo podrá acelerar si solo falta esperar", () => {
    expect(homePaceEntry(review({ fasterBlockers: ["cooldown"], fasterAvailableDate: "2026-12-28" })))
      .toEqual({ kind: "waiting", pace: "s", date: "2026-12-28" });
    expect(homePaceEntry(review({ fasterBlockers: ["break", "symptoms"], fasterAvailableDate: "2026-12-28" })))
      .toEqual({ kind: "blocked", pace: "s", reason: "symptoms" });
  });

  it("en el ritmo más rápido o sin aceleraciones solo permite ajustar", () => {
    expect(homePaceEntry(review({ current: option("max", 1600, null), faster: null, fasterBlockers: ["max_pace"] })).kind)
      .toBe("settled");
    expect(homePaceEntry(review({ fasterBlockers: ["limit"] })).kind).toBe("settled");
  });

  it("formatea la fecha civil del plan sin moverla por la zona horaria", () => {
    expect(formatPlanDate("2026-12-01", "es")).toMatch(/^1 de dic/);
    expect(formatPlanDate("2027-10-23", "en", true)).toBe("Oct 23, 2027");
  });
});

describe("Revisión de Acelerar", () => {
  beforeEach(() => change.mockResolvedValue(review({ current: option("m", 1760, "2027-10-23"), accelerationsUsed: 1 })));

  it("compara hoy con mañana y explica las consecuencias antes de confirmar", () => {
    renderSheet();
    expect(screen.getByText("1.870 kcal")).toBeTruthy();
    expect(screen.getByText("1.760 kcal")).toBeTruthy();
    expect(screen.getByText("Después de este plan")).toBeTruthy();
    expect(screen.getByText(/Comerás 110 kcal menos al día\. El plan nunca baja de 1.200 kcal\./)).toBeTruthy();
    expect(screen.getByText(/Te quedan 2 de 2 aceleraciones/)).toBeTruthy();
  });

  it("no acelera con un toque: exige la casilla y mantener presionado", async () => {
    vi.useFakeTimers();
    renderSheet();
    const hold = screen.getByText("Mantén presionado para acelerar").closest("button")!;
    expect(hold.disabled).toBe(true);
    fireEvent.click(hold);
    expect(change).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(hold.disabled).toBe(false);
    fireEvent.click(hold);
    fireEvent.pointerDown(hold);
    await act(async () => { vi.advanceTimersByTime(800); });
    fireEvent.pointerUp(hold);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(change).not.toHaveBeenCalled();

    fireEvent.pointerDown(hold);
    await act(async () => { vi.advanceTimersByTime(1800); });
    expect(change).toHaveBeenCalledWith("user-1", "m", 3);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText("Plan acelerado")).toBeTruthy();
  });

  it("también se confirma sosteniendo Espacio con el teclado", async () => {
    vi.useFakeTimers();
    renderSheet();
    fireEvent.click(screen.getByRole("checkbox"));
    const hold = screen.getByText("Mantén presionado para acelerar").closest("button")!;
    fireEvent.keyDown(hold, { key: " " });
    await act(async () => { vi.advanceTimersByTime(1800); });
    expect(change).toHaveBeenCalledOnce();
  });

  it("explica el bloqueo y lleva a registrar el peso cuando falta", () => {
    const onLogWeight = vi.fn();
    renderSheet(review({ fasterBlockers: ["weigh_in"] }), { onLogWeight });
    expect(screen.queryByText("Mantén presionado para acelerar")).toBeNull();
    expect(screen.getByText("Registra tu peso de esta semana para calcular el cambio con datos reales.")).toBeTruthy();
    fireEvent.click(screen.getByText("Registrar mi peso"));
    expect(onLogWeight).toHaveBeenCalledOnce();
  });

  it("con síntomas recientes no ofrece acelerar y sí volver al ritmo anterior", () => {
    renderSheet(review({
      current: option("m", 1760, "2027-10-23"), fasterBlockers: ["symptoms"], slower: option("s", 1870, null), slowerBlockers: [],
    }));
    expect(screen.getByText(/Registraste hambre o mareo/)).toBeTruthy();
    expect(screen.getByText("Volver a ritmo suave")).toBeTruthy();
    expect(screen.queryByText("Mantén presionado para acelerar")).toBeNull();
  });

  it("si el plan cambió mientras revisaba, lo dice y pide revisar otra vez", async () => {
    const { ApiError } = await import("../../../../utils/apiClient");
    change.mockRejectedValue(new ApiError({ message: "conflict", status: 409 }));
    vi.useFakeTimers();
    renderSheet();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.pointerDown(screen.getByText("Mantén presionado para acelerar").closest("button")!);
    await act(async () => { vi.advanceTimersByTime(1800); });
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("alert").textContent).toBe("Tu plan cambió mientras lo revisabas. Revisa los datos de nuevo.");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });
});
