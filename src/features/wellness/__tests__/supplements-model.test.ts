import { describe, expect, it } from "vitest";
import type { MedicationDose, MedicationEvent, MedicationTreatment } from "../../../utils/medicationsApi";
import {
  activeSupplements,
  dayPartOf,
  groupByDayPart,
  nextDose,
  pendingCount,
  todayDoses,
  todayProgress,
  weekAdherence,
} from "../supplements/supplements-model";

const treatment = (id: string, patch: Partial<MedicationTreatment> = {}): MedicationTreatment => ({
  id, medicationId: null, name: id, productType: "supplement", status: "active", origin: "patient_reported",
  revision: 1, createdAt: "2026-12-01T00:00:00Z", dosage: 1, unit: "g", route: "oral", instructions: "",
  times: ["08:00"], timeZone: "America/Bogota", startDate: "2026-12-01", endDate: null, ...patch,
});
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();
const event = (treatmentId: string, status: MedicationEvent["status"], occurredAt: string): MedicationEvent => ({
  id: `${treatmentId}-${occurredAt}`, doseId: "d", treatmentId, name: treatmentId, status, occurredAt,
  recordedAt: occurredAt, reason: null, origin: "patient_reported",
});
const dose = (id: string, treatmentId: string, scheduledAt: string, status: MedicationDose["status"] = "pending"): MedicationDose => ({
  id, treatmentId, name: treatmentId, dosage: 1, unit: "g", scheduledAt, timeZone: "America/Bogota",
  status, occurredAt: null, revision: 1,
});

// Miércoles 9 de diciembre de 2026, 15:00.
const now = new Date(2026, 11, 9, 15);

describe("suplementos (AWA-208)", () => {
  it("solo cuenta suplementos activos", () => {
    const list = activeSupplements([treatment("omega"), treatment("med", { productType: "medication" }), treatment("old", { status: "paused" })]);
    expect(list.map((item) => item.id)).toEqual(["omega"]);
  });

  it("semana de lunes a domingo: registros reales, hoy y futuro", () => {
    const ids = new Set(["omega"]);
    const week = weekAdherence([
      event("omega", "taken", at(2026, 12, 7)),
      event("omega", "omitted", at(2026, 12, 8)),
      event("omega", "taken", at(2026, 12, 8, 20)),
      event("otro", "omitted", at(2026, 12, 7)),
    ], ids, now);
    expect(week.days.map((day) => day.state)).toEqual(["taken", "partial", "today", "future", "future", "future", "future"]);
    expect(week.percent).toBe(67);
  });

  it("sin registros no hay porcentaje ni días omitidos", () => {
    const week = weekAdherence([], new Set(["omega"]), now);
    expect(week.percent).toBeNull();
    expect(week.days.slice(0, 2).map((day) => day.state)).toEqual(["none", "none"]);
  });

  it("tomas de hoy ordenadas y con estado accionable", () => {
    const items = todayDoses([
      dose("c", "colageno", at(2026, 12, 9, 21)),
      dose("a", "omega", at(2026, 12, 9, 8), "taken"),
      dose("b", "creatina", at(2026, 12, 9, 14)),
      dose("x", "med", at(2026, 12, 9, 10)),
    ], [treatment("omega"), treatment("creatina"), treatment("colageno"), treatment("med", { productType: "medication" })], now);
    expect(items.map((item) => [item.dose.id, item.state])).toEqual([["a", "taken"], ["b", "due"], ["c", "upcoming"]]);
    expect(pendingCount(items)).toBe(2);
  });

  it("agrupa por momento del día y mide el avance real de hoy", () => {
    const items = todayDoses([
      dose("n", "magnesio", at(2026, 12, 9, 22)),
      dose("m", "omega", at(2026, 12, 9, 8), "taken"),
      dose("t", "creatina", at(2026, 12, 9, 14)),
      dose("o", "colageno", at(2026, 12, 9, 9), "omitted"),
      dose("e", "zinc", at(2026, 12, 9, 2)),
    ], [treatment("omega"), treatment("creatina"), treatment("colageno"), treatment("magnesio"), treatment("zinc")], now);
    expect(groupByDayPart(items).map((group) => [group.part, group.items.map((item) => item.dose.id)])).toEqual([
      ["morning", ["m", "o"]],
      ["afternoon", ["t"]],
      ["night", ["e", "n"]],
    ]);
    expect(dayPartOf(at(2026, 12, 9, 12))).toBe("afternoon");
    expect(dayPartOf(at(2026, 12, 9, 18))).toBe("night");
    expect(todayProgress(items)).toEqual({ taken: 1, total: 5 });
    // La vencida más antigua va antes que la próxima.
    expect(nextDose(items)?.dose.id).toBe("e");
    expect(nextDose([])).toBeUndefined();
  });
});
