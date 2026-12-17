import { describe, expect, it } from "vitest";
import { normalizeVitaActions } from "../vitaActions";

describe("contrato BACK v1 de acciones Vita", () => {
  const action = { type: "navigate", destination: "podcast", resourceId: "assigned-id", localDate: "2026-11-14", resourceVersion: "revision" };
  it("acepta solo destinos conocidos con fecha y revisión", () => {
    expect(normalizeVitaActions([action])).toEqual([action]);
    expect(normalizeVitaActions([{ ...action, destination: "https://external.invalid" }, { ...action, type: "complete_task" }, { ...action, resourceVersion: "" }, { ...action, localDate: null }])).toEqual([]);
  });
  it("descarta campos ejecutables y no habilita citas", () => {
    expect(normalizeVitaActions([{ ...action, url: "https://external.invalid", userId: "other-patient" }])).toEqual([action]);
    expect(normalizeVitaActions([{ ...action, destination: "appointments" }])).toEqual([]);
    expect(normalizeVitaActions(null)).toEqual([]);
  });
});

it("solo acepta destinos simples cerrados y conserva los permisos de recursos v1", () => {
  const go = (destination: string) => ({ type: "navigate", destination });
  expect(normalizeVitaActions([go("program"), go("protocol"), go("exercise"), go("progress"),
    go("assessments"), go("podcast"), go("__proto__"), go("https://external.invalid"),
    { type: "guided_workout" }, { type: "open_sos", motivo: "" }]))
    .toEqual([go("protocol"), go("wellness-exercise"), go("wellness-vitals")]);
});

it("acepta resourceId nulo del DTO de navegación simple sin degradar un recurso versionado", () => {
  const action = { type: "navigate", destination: "medications" };
  expect(normalizeVitaActions([{ ...action, resourceId: null }])).toEqual([action]);
  expect(normalizeVitaActions([{ ...action, resourceId: null, resourceVersion: "" }])).toEqual([]);
});

it("una acción guardada con la ruta vieja de Peso e IMC abre Salud (AWA-217)", () => {
  expect(normalizeVitaActions([{ type: "navigate", destination: "wellness-weight" }]))
    .toEqual([{ type: "navigate", destination: "wellness-health" }]);
  expect(normalizeVitaActions([
    { type: "navigate", destination: "wellness-weight" }, { type: "navigate", destination: "wellness-health" },
  ])).toHaveLength(1);
});
