import { describe, expect, it } from "vitest";
import type { MeasurementItemDto } from "../../../../services/measurements/types";
import { bodyDays, measurementOrigin, measurementReadings, resolveByDate } from "../body-precedence";
import type { BodyReading } from "../body-precedence";

const item = (over: Partial<MeasurementItemDto>): MeasurementItemDto => ({
  id: Math.random().toString(36), metricCode: "weight", metricName: "Peso", value: 80, unitCode: "kg", unitSymbol: "kg",
  observedAt: "2026-12-08T12:00:00-05:00", source: "professional", ...over,
});

describe("regla común de precedencia (AWA-217)", () => {
  it("en la misma fecha gana la mayor confianza: equipo/lab > dispositivo > persona > plan", () => {
    const day = "2026-12-08";
    const at = (origin: BodyReading["origin"], value: number): BodyReading => ({ date: day, value, origin });
    expect(resolveByDate([at("plan", 1), at("close-day", 2), at("device", 3), at("team", 4)])[0].value).toBe(4);
    expect(resolveByDate([at("team", 4), at("device", 3), at("close-day", 2)])[0].value).toBe(4);
    expect(resolveByDate([at("lab", 5), at("device", 3)])[0].origin).toBe("lab");
    expect(resolveByDate([at("patient", 2), at("device", 3)])[0].origin).toBe("device");
    expect(resolveByDate([at("plan", 1), at("close-day", 2)])[0].origin).toBe("close-day");
  });

  it("con la misma confianza gana la toma más reciente; sin hora, la que llega después", () => {
    const morning: BodyReading = { date: "2026-12-08", value: 80, origin: "team", observedAt: "2026-12-08T08:00:00-05:00" };
    const night: BodyReading = { ...morning, value: 81, observedAt: "2026-12-08T20:00:00-05:00" };
    expect(resolveByDate([night, morning])[0].value).toBe(81);
    expect(resolveByDate([morning, night])[0].value).toBe(81);
    const local: BodyReading = { date: "2026-12-08", value: 70, origin: "close-day" };
    expect(resolveByDate([local, { ...local, value: 71 }])[0].value).toBe(71);
  });

  it("una lectura por fecha, en orden, sin valores inválidos", () => {
    const out = resolveByDate([
      { date: "2026-12-09", value: 2, origin: "team" }, { date: "2026-12-07", value: 1, origin: "team" },
      { date: "2026-12-08", value: 0, origin: "team" }, { date: "08/12/2026", value: 3, origin: "team" },
      { date: "2026-12-10", value: Number.NaN, origin: "team" },
    ]);
    expect(out.map(({ date }) => date)).toEqual(["2026-12-07", "2026-12-09"]);
  });

  it("deduce el origen de cada medición clínica", () => {
    expect(measurementOrigin(item({ source: "professional" }))).toBe("team");
    expect(measurementOrigin(item({ source: "seed-hist" }))).toBe("team");
    expect(measurementOrigin(item({ source: "lab" }))).toBe("lab");
    expect(measurementOrigin(item({ source: "x", sourceChannel: "lab" }))).toBe("lab");
    expect(measurementOrigin(item({ source: "device" }))).toBe("device");
    expect(measurementOrigin(item({ source: "x", sourceChannel: "device" }))).toBe("device");
    expect(measurementOrigin(item({ source: "mobile" }))).toBe("patient");
    expect(measurementOrigin(item({ source: "professional", reportedBy: "patient" }))).toBe("patient");
  });

  it("descarta mediciones reemplazadas y de otro código", () => {
    const readings = measurementReadings([
      item({ value: 80 }), item({ value: 81, status: "superseded" }), item({ metricCode: "waist", value: 90 }),
    ], "weight");
    expect(readings.map(({ value }) => value)).toEqual([80]);
  });

  it("bodyDays junta cierres, historial y mediciones: Salud y Progreso ven el mismo número", () => {
    const days = bodyDays({
      logs: [{ date: "2026-12-07", weightKg: 82.4, waistCm: 91 }, { date: "2026-12-08", weightKg: 85, waistCm: null }],
      history: { heightCm: 174, metrics: [{ code: "weight", unit: "kg", target: null, favorableDirection: null, points: [{ date: "2026-12-08", value: 82 }] }] },
      measurements: [item({ metricCode: "waist", value: 89, observedAt: "2026-12-07T12:00:00-05:00" })],
    });
    expect(days.weightKg.map(({ date, value, origin }) => [date, value, origin])).toEqual([
      ["2026-12-07", 82.4, "close-day"], ["2026-12-08", 82, "team"],
    ]);
    expect(days.waistCm.map(({ date, value, origin }) => [date, value, origin])).toEqual([["2026-12-07", 89, "team"]]);
  });
});
