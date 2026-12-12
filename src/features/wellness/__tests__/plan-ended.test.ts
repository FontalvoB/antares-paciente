import { describe, expect, it } from "vitest";
import { nutritionPlanEnded } from "../nutrition/plan-ended";

describe("plan de 30 días terminado (N5)", () => {
  it("termina solo cuando hoy es posterior a endDate", () => {
    expect(nutritionPlanEnded({ endDate: "2026-12-04" }, "2026-12-11")).toBe(true);
    expect(nutritionPlanEnded({ endDate: "2026-12-11T23:59:59" }, "2026-12-11")).toBe(false);
    expect(nutritionPlanEnded({ endDate: "2026-12-20" }, "2026-12-11")).toBe(false);
  });

  it("sin plan o sin fecha válida no se da por terminado", () => {
    expect(nutritionPlanEnded(null, "2026-12-11")).toBe(false);
    expect(nutritionPlanEnded({ endDate: null }, "2026-12-11")).toBe(false);
    expect(nutritionPlanEnded({ endDate: "pronto" }, "2026-12-11")).toBe(false);
  });
});
