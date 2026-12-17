import { describe, expect, it } from "vitest";
import type { MeasurementItemDto } from "../../../../services/measurements/types";
import { buildMeasures, measuredHeightM, waistHipRatio } from "../body-measures";
import type { BodyReading } from "../body-precedence";

const item = (metricCode: string, value: number, day: string, over: Partial<MeasurementItemDto> = {}): MeasurementItemDto => ({
  id: metricCode + day + value, metricCode, metricName: metricCode, value, unitCode: "cm", unitSymbol: "cm",
  observedAt: `${day}T12:00:00-05:00`, source: "professional", ...over,
});
const reading = (date: string, value: number): BodyReading => ({ date, value, origin: "team" });

describe("Medidas de Salud (AWA-217)", () => {
  it("cintura y cadera primero, luego muñeca y % de grasa, con su origen", () => {
    const { rows } = buildMeasures({
      items: [item("hip", 104, "2026-12-01"), item("wrist", 17, "2026-12-01", { source: "mobile" }), item("body_fat", 28, "2026-12-01", { unitCode: "%", unitSymbol: "%" })],
      waist: [reading("2026-12-02", 92)], sex: "M",
    });
    expect(rows.map(({ id }) => id)).toEqual(["waist", "hip", "wrist", "body_fat"]);
    expect(rows[1].latest).toMatchObject({ value: 104, origin: "team" });
    expect(rows[2].latest).toMatchObject({ value: 17, origin: "patient" });
    expect(rows[3].latest?.value).toBe(28);
  });

  it("sin datos, cada fila queda vacía y sin índice", () => {
    const { rows, ratio } = buildMeasures({ items: undefined, waist: [], sex: null });
    expect(rows.every(({ latest, change }) => latest === null && change === null)).toBe(true);
    expect(ratio).toBeNull();
  });

  it("convierte cadera y muñeca en mm o m a cm", () => {
    const { rows } = buildMeasures({
      items: [item("hip", 1040, "2026-12-01", { unitCode: "mm", unitSymbol: "mm" }), item("wrist", 0.17, "2026-12-01", { unitCode: "m", unitSymbol: "m" })],
      waist: [], sex: null,
    });
    expect(rows[1].latest?.value).toBe(104);
    expect(rows[2].latest?.value).toBeCloseTo(17);
  });

  it("el cambio compara con la lectura más antigua de los 30 días previos", () => {
    const { rows } = buildMeasures({
      items: [], sex: null,
      waist: [reading("2026-10-01", 99), reading("2026-11-10", 95), reading("2026-11-20", 94), reading("2026-12-08", 92.5)],
    });
    expect(rows[0].change).toBe(-2.5);
    const alone = buildMeasures({ items: [], sex: null, waist: [reading("2026-10-01", 99), reading("2026-12-08", 92)] });
    expect(alone.rows[0].change).toBeNull();
  });

  it("índice cintura/cadera solo con menos de 30 días entre medidas, con la referencia por sexo", () => {
    expect(waistHipRatio(reading("2026-12-08", 92), reading("2026-11-09", 100), "M")).toEqual({ value: 0.92, limit: 0.9, within: false });
    expect(waistHipRatio(reading("2026-12-08", 92), reading("2026-11-08", 100), "M")).toBeNull();
    expect(waistHipRatio(reading("2026-12-08", 80), reading("2026-12-08", 100), "F")).toEqual({ value: 0.8, limit: 0.85, within: true });
    expect(waistHipRatio(reading("2026-12-08", 80), reading("2026-12-08", 100), null)).toEqual({ value: 0.8, limit: null, within: null });
    expect(waistHipRatio(null, reading("2026-12-08", 100), "F")).toBeNull();
  });

  it("estatura: la medición vigente más reciente, en metros", () => {
    expect(measuredHeightM([
      item("height", 172, "2026-01-01"), item("height", 174, "2026-11-01"),
      item("height", 190, "2026-12-01", { status: "superseded" }), item("weight", 80, "2026-12-05"),
    ])).toBe(1.74);
    expect(measuredHeightM([])).toBeNull();
  });
});
