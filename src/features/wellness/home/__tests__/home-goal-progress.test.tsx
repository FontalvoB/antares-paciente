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

const plan = {
  startDate: "2026-11-29", createdAt: "2026-12-01T12:00:00Z", totalDays: 365,
  weightKg: 82, targetWeightKg: 74,
};

describe("Avance del objetivo en Inicio", () => {
  it("muestra el cambio hacia la meta de peso desde la medición inicial", () => {
    const { container } = render(<HomeGoalProgress goal="Bajar de peso" plan={plan} day={12}
      weight={{ date: "2026-12-10", kg: 78.8, source: "clinical" }} loading={false} onDefine={vi.fn()} />);
    expect(screen.getByText("3,2 de 8 kg")).toBeTruthy();
    expect(container.querySelector("ion-progress-bar")?.value).toBeCloseTo(0.4);
  });

  it("usa el día confirmado cuando el plan no define una meta de peso", () => {
    render(<HomeGoalProgress goal="Subir masa muscular" plan={{ ...plan, targetWeightKg: null }}
      day={12} weight={null} loading={false} onDefine={vi.fn()} />);
    expect(screen.getByText("Día 12 de 365")).toBeTruthy();
  });

  it("ofrece definir el objetivo si el único peso es anterior al objetivo vigente", () => {
    const onDefine = vi.fn();
    render(<HomeGoalProgress goal="Bajar de peso" plan={plan} day={12}
      weight={{ date: "2026-11-29", kg: 78.8, source: "clinical" }} loading={false} onDefine={onDefine} />);
    fireEvent.click(screen.getByText("Definir mi objetivo"));
    expect(onDefine).toHaveBeenCalledOnce();
  });
});
