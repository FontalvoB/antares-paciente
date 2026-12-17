import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../../i18n/I18nContext";
import { MeasurementCurve } from "../MeasurementCurve";
import { buildCalendar } from "../year-data";
import type { CalendarHistory } from "../year-data";
import type { UnitPrefs } from "../../vitals/unit-prefs";

afterEach(cleanup);

const units: UnitPrefs = { weight: "kg", temperature: "°C", glucose: "mg/dL" };
const today = "2026-01-30";

type Readings = Record<string, { adherence: number; weightKg?: number; waistCm?: number }>;

function days(readings: Readings) {
  const history: CalendarHistory = Object.fromEntries(Object.entries(readings)
    .map(([date, reading]) => [date, { weightKg: null, waistCm: null, ...reading }]));
  return buildCalendar("2026-01-01", today, history)[0].days.filter(({ date }) => date <= today);
}

function renderCurve(history: Readings, metric: "weightKg" | "waistCm", onRecord?: () => void) {
  return render(
    <I18nProvider>
      <MeasurementCurve days={days(history)} milestones={[]} metric={metric} units={units} onRecord={onRecord} />
    </I18nProvider>,
  );
}

describe("MeasurementCurve", () => {
  it("invites to log the optional waist when the period reaches today, without scolding", () => {
    const onRecord = vi.fn();
    renderCurve({ "2026-01-05": { adherence: 100, weightKg: 80 } }, "waistCm", onRecord);
    expect(screen.getByText("Opcional")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    fireEvent.click(screen.getByText("Anotar cintura"));
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("keeps a neutral empty text for past periods", () => {
    renderCurve({}, "waistCm");
    expect(screen.getByText("Sin mediciones en este período.")).toBeTruthy();
    expect(screen.queryByText("Anotar cintura")).toBeNull();
  });

  it("leads with the latest value and the change since the first reading", () => {
    const { container } = renderCurve({
      "2026-01-02": { adherence: 100, weightKg: 80 },
      "2026-01-03": { adherence: 100, weightKg: 79.6 },
      "2026-01-04": { adherence: 100, weightKg: 79.4 },
    }, "weightKg");
    expect(container.querySelector(".wy-curve-figure strong")?.textContent).toMatch(/79[,.]4\s*kg/);
    expect(container.querySelector(".wy-curve-figure small")?.textContent).toMatch(/-0[,.]6\s*kg desde el 2 ene/);
    expect(container.querySelectorAll(".wy-point")).toHaveLength(3);
    expect(container.querySelectorAll(".wy-gap")).toHaveLength(0);
  });

  it("draws long pauses as dashed gaps, but not a regular weekly rhythm", () => {
    const daily = renderCurve({
      "2026-01-02": { adherence: 100, weightKg: 80 },
      "2026-01-03": { adherence: 100, weightKg: 79.8 },
      "2026-01-04": { adherence: 100, weightKg: 79.7 },
      "2026-01-20": { adherence: 100, weightKg: 79 },
    }, "weightKg");
    expect(daily.container.querySelectorAll(".wy-gap")).toHaveLength(1);
    expect(daily.container.querySelectorAll(".wy-line")).toHaveLength(2);
    cleanup();

    const weekly = renderCurve({
      "2026-01-02": { adherence: 100, waistCm: 92 },
      "2026-01-09": { adherence: 100, waistCm: 91.6 },
      "2026-01-16": { adherence: 100, waistCm: 91.1 },
    }, "waistCm");
    expect(weekly.container.querySelectorAll(".wy-gap")).toHaveLength(0);
    expect(weekly.container.querySelectorAll(".wy-line")).toHaveLength(1);
  });

  it("asks for one more reading when there is only one", () => {
    renderCurve({ "2026-01-09": { adherence: 100, waistCm: 92 } }, "waistCm");
    expect(screen.getByText("Con otra medida verás la tendencia.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Curva de Cintura" })).toBeTruthy();
  });
});
