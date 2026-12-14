import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomeGoalProgress } from "../HomeGoalProgress";

vi.mock("../../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (text: string, params: Record<string, string> = {}) => text.replace(/\{(\w+)\}/g, (_, key) => params[key]),
  }),
}));

afterEach(cleanup);

const initial = { start: null, latest: null, target: null, status: "ready", loadFailed: false } as const;
const point = (kg: number, date: string) => ({ kg, date, source: "clinical" as const });
function renderGoal(weight: Partial<ComponentProps<typeof HomeGoalProgress>["weight"]>,
  goal: string | null = "Bajar de peso", onOpen = vi.fn()) {
  return render(<HomeGoalProgress goal={goal} weight={{ ...initial, ...weight }} onOpen={onOpen} />);
}

describe("Avance del objetivo en Inicio", () => {
  it.each([
    [74.6, 71.6, 62, 66, 3 / 8.6],
    [62, 68, 74, 76, 0.5],
    [72, 75, 62, 66, 0],
    [72, 65, 62, 66, 1],
    [72, 60, 62, 66, 0],
  ])("mide el avance de %s a %s con meta %s–%s", (start, latest, lo, hi, progress) => {
    const { container } = renderGoal({
      start: point(start, "2026-11-29"), latest: point(latest, "2026-12-14"), target: { lo, hi },
    });
    expect(container.querySelector("ion-progress-bar")?.value).toBeCloseTo(progress);
  });

  it("muestra peso actual y cambio sin barra cuando falta el rango objetivo", () => {
    const { container } = renderGoal({ start: point(74.6, "2026-11-29"), latest: point(71.6, "2026-12-14") }, null);
    expect(screen.getByText("Peso e IMC")).toBeTruthy();
    expect(container.querySelector(".hm2-goal-value")?.textContent).toBe("71,6kg");
    expect(screen.getByText("3 kg desde 74,6 kg")).toBeTruthy();
    expect(container.querySelector("ion-progress-bar")).toBeNull();
  });

  it("invita a registrar el primer peso y abre la pantalla de peso", () => {
    const onOpen = vi.fn();
    renderGoal({}, "Subir masa muscular", onOpen);
    fireEvent.click(screen.getByText("Registra tu peso"));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("con un registro presenta el peso sin inventar una segunda medición", () => {
    const latest = point(74.6, "2026-12-14");
    const { container } = renderGoal({ start: latest, latest, target: { lo: null, hi: 66 } });
    expect(container.querySelector(".hm2-goal-value")?.textContent).toBe("74,6kg");
    expect(screen.getByText("Meta Hasta 66 kg")).toBeTruthy();
    expect(container.querySelector(".hm2-goal-change")).toBeNull();
    expect(container.querySelector("ion-progress-bar")?.value).toBe(0);
  });
});

it("mantiene visible la meta exacta aun sin mediciones", () => {
  renderGoal({ target: { lo: 67, hi: 67 } }, null);
  expect(screen.getByText("Objetivo de peso")).toBeTruthy();
  expect(screen.getByText("Meta 67 kg")).toBeTruthy();
  expect(screen.getByText("Registra tu peso")).toBeTruthy();
});

it("sin meta personal ofrece el objetivo diario y separa el registro de peso", () => {
  const onOpen = vi.fn();
  const onOpenPlan = vi.fn();
  const view = render(<HomeGoalProgress goal={null} weight={initial} steps={{ value: 2, goal: 5 }}
    onOpen={onOpen} onOpenPlan={onOpenPlan} />);
  expect(view.container.querySelector("ion-progress-bar")?.value).toBeCloseTo(0.4);
  fireEvent.click(screen.getByText("Objetivo de hoy"));
  expect(onOpenPlan).toHaveBeenCalledOnce();
  expect(onOpen).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Registra tu peso"));
  expect(onOpen).toHaveBeenCalledOnce();
});
