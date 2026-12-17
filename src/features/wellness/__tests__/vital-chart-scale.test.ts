import { describe, expect, it } from "vitest";
import { DEFAULT_UNITS, toDisplayValue } from "../vitals/unit-prefs";
import { vitalChart } from "../vitals/vital-metrics-ui";
import { VITAL_METRIC_IDS } from "../vitals/vitals-store";
import type { VitalMetric } from "../vitals/vitals-store";
import { domainTicks, firstUsefulWindow, honestDomain, monotoneSegments, weeklyRanges } from "../vitals/vital-chart-scale";

describe("escala de la gráfica de vitales", () => {
  it("no convierte un latido de diferencia en una caída", () => {
    const { domain: [low, high] } = honestDomain([66, 67], { minSpan: 40, steps: [20] });
    expect(high - low).toBeGreaterThanOrEqual(40);
    expect(1 / (high - low)).toBeLessThan(.03);
  });

  it("contiene siempre todas las lecturas, también las extremas", () => {
    for (const values of [[0], [30, 220], [59, 61], [119, 121]]) {
      const { domain: [low, high] } = honestDomain(values, { minSpan: 40, steps: [20] });
      expect(low).toBeGreaterThanOrEqual(0);
      expect(low).toBeLessThanOrEqual(Math.min(...values));
      expect(high).toBeGreaterThanOrEqual(Math.max(...values));
      const ticks = domainTicks([low, high], 20);
      expect(ticks.length).toBeLessThanOrEqual(8);
    }
  });

  it.each(VITAL_METRIC_IDS)("%s: eje con pocos tramos que contiene cada lectura, en ambas unidades", metric => {
    const samples: Record<VitalMetric, number[][]> = {
      heartRate: [[66, 68]], bloodPressure: [[118, 76], [190, 60]], oxygen: [[98], [100, 99], [72, 98]],
      steps: [[0], [432], [7420, 6420], [48_210]], sleep: [[6.87], [0], [24]], weight: [[90], [72.4, 92]],
      temperature: [[36.4], [35.1, 40.2], [-4]], glucose: [[92], [60, 410]],
    };
    for (const prefs of [DEFAULT_UNITS, { weight: "lb", temperature: "°F", glucose: "mmol/L" } as const]) {
      const spec = vitalChart(metric, prefs);
      for (const sample of samples[metric]) {
        const values = sample.map(value => toDisplayValue(metric, value, prefs));
        const { domain, step } = honestDomain(values, spec);
        expect(domain[0]).toBeLessThanOrEqual(Math.min(...values));
        expect(domain[1]).toBeGreaterThanOrEqual(Math.max(...values));
        expect(domain[1]).toBeLessThanOrEqual(spec.max ?? Infinity);
        const ticks = domainTicks(domain, step).length;
        expect(ticks).toBeGreaterThanOrEqual(2);
        expect(ticks).toBeLessThanOrEqual(5);
      }
    }
  });

  it("los totales del día nacen en cero y el oxígeno no pasa de 100", () => {
    expect(honestDomain([7420, 6420], vitalChart("steps", DEFAULT_UNITS)).domain[0]).toBe(0);
    expect(honestDomain([6.87], vitalChart("sleep", DEFAULT_UNITS)).domain).toEqual([0, 8]);
    expect(honestDomain([98], vitalChart("oxygen", DEFAULT_UNITS)).domain).toEqual([90, 100]);
  });

  it("la curva pasa por cada lectura y no inventa picos", () => {
    const points = [{ x: 0, y: 10 }, { x: 10, y: 40 }, { x: 20, y: 40 }, { x: 30, y: 5 }];
    const segments = monotoneSegments(points);
    expect(segments).toHaveLength(3);
    segments.forEach((segment, i) => {
      const ys = segment.match(/-?[\d.]+/g)!.map(Number).filter((_, n) => n % 2);
      expect(ys[0]).toBe(points[i].y);
      expect(ys.at(-1)).toBe(points[i + 1].y);
      for (const y of ys) {
        expect(y).toBeGreaterThanOrEqual(Math.min(points[i].y, points[i + 1].y) - 1e-9);
        expect(y).toBeLessThanOrEqual(Math.max(points[i].y, points[i + 1].y) + 1e-9);
      }
    });
  });

  it("abre en el primer período con algo que mirar", () => {
    const today = "2026-12-16";
    expect(firstUsefulWindow(["2026-12-16", "2026-12-15", "2026-12-14"], today)).toBe(7);
    expect(firstUsefulWindow(["2026-12-11", "2026-12-10", "2026-12-02"], today)).toBe(30);
    expect(firstUsefulWindow(["2026-12-16"], today)).toBe(7);
    expect(firstUsefulWindow(["2026-10-01"], today)).toBe(90);
    expect(firstUsefulWindow([], today)).toBe(7);
  });

  it("resume por semana con el mínimo y el máximo reales, sin inventar semanas", () => {
    const at = (date: string, low: number, high = low) => ({ date, low, high });
    expect(weeklyRanges([
      at("2026-11-08", 68), at("2026-12-09", 70, 81), at("2026-12-10", 67), at("2026-12-16", 68),
    ], "2026-12-16")).toEqual([
      { week: 5, low: 68, high: 68 },
      { week: 1, low: 70, high: 81 },
      { week: 0, low: 67, high: 68 },
    ]);
    expect(weeklyRanges([], "2026-12-16")).toEqual([]);
  });
});
