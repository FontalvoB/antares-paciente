import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DietStateCard } from "../nutrition/components/DietStateCard";
import type { NutritionFormat } from "../nutrition/nutrition-format";

const fmt = { t: (key: string) => key } as unknown as NutritionFormat;

describe("estados sin menú de Nutrición (N6)", () => {
  it("el error explica qué pasó y reintenta", () => {
    const onRetry = vi.fn();
    render(
      <DietStateCard
        state="error"
        onRetry={onRetry}
        onAskVita={vi.fn()}
        fmt={fmt}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "No pudimos cargar tu menú de hoy",
    );
    fireEvent.click(screen.getByText("Reintentar"));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("sin plan ofrece a Vita como salida", () => {
    const onAskVita = vi.fn();
    render(
      <DietStateCard
        state="unlinked"
        onRetry={vi.fn()}
        onAskVita={onAskVita}
        fmt={fmt}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "Tu menú llega con tu plan",
    );
    fireEvent.click(screen.getByText("Pregúntale a Vita"));
    expect(onAskVita).toHaveBeenCalledOnce();
  });

  it("bloqueado usa el detalle de revisión cuando lo hay", () => {
    render(
      <DietStateCard
        state="locked"
        detail="En revisión profesional."
        onRetry={vi.fn()}
        onAskVita={vi.fn()}
        fmt={fmt}
      />,
    );
    expect(screen.getByText("En revisión profesional.")).toBeTruthy();
  });
});
