import { describe, expect, it } from "vitest";
import { companionMessage } from "../companion";
import { markVitaNudgeShown, shouldShowVitaNudge } from "../dock";

const t = (key: string, params?: Record<string, string>) =>
  key.replace(/\{(\w+)\}/g, (_, name) => params?.[name] ?? "");

describe("Vita acompaña", () => {
  it("separa cuentas, módulos y días sin guardar los datos del aviso", () => {
    const now = new Date(2026, 11, 12, 23, 58);
    markVitaNudgeShown("abc:diet", now);
    expect(shouldShowVitaNudge("abc:diet", now)).toBe(false);
    expect(shouldShowVitaNudge("abc:exercise", now)).toBe(true);
    expect(shouldShowVitaNudge("def:diet", now)).toBe(true);
    expect(shouldShowVitaNudge("abc:diet", new Date(2026, 11, 13))).toBe(true);
    expect(shouldShowVitaNudge(null, now)).toBe(false);
  });

  it("prefiere el motivo del motor y respeta la sesión guiada", () => {
    const data = { reason: "Hoy el plan es más suave.", minutes: 17 };
    expect(companionMessage("exercise", {}, data, 10, t)).toBe(data.reason);
    expect(companionMessage("exercise", { sessionActive: true }, data, 10, t)).toBe("");
    expect(companionMessage("exercise", {}, {}, 10, t)).toBe("");
  });

  it("solo recuerda el agua si falta para la meta y usa la comida que toca", () => {
    const data = { meal: "Almuerzo", water: 750, goal: 1600 };
    expect(companionMessage("diet", {}, data, 10, t)).toContain("750 ml");
    expect(companionMessage("diet", {}, data, 12, t)).toContain("Almuerzo");
    expect(companionMessage("diet", {}, { ...data, water: 1600 }, 17, t)).toContain("Almuerzo");
  });

  it("no insiste con la sesión si está hecha, el día cerró o faltan datos", () => {
    const summary = { pendingSteps: "exercise,vitals", protocolDone: 2, protocolTotal: 5 };
    const data = { minutes: 25 };
    expect(companionMessage("protocol", summary, data, 17, t)).toContain("25 min");
    expect(companionMessage("protocol", { ...summary, pendingSteps: "vitals" }, data, 17, t)).toContain("signos vitales");
    expect(companionMessage("protocol", { ...summary, closedToday: true }, data, 17, t)).toContain("cerraste");
    expect(companionMessage("protocol", summary, { unavailable: true }, 17, t)).toBe("");
  });
});
