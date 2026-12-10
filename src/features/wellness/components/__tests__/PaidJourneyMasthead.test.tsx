import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PaidJourneyMasthead } from "../PaidJourneyMasthead";

vi.mock("../../../../components/LanguageToggle", () => ({
  LanguageToggle: () => <button type="button">ES</button>,
}));

afterEach(cleanup);

describe("PaidJourneyMasthead", () => {
  it("en el cuestionario usa la Burbuja sin rostro, el nombre, la etiqueta de prueba y el idioma", () => {
    const { container } = render(<PaidJourneyMasthead subtitle="Flujo de prueba" variant="questionnaire" />);
    const header = container.querySelector("header.journey-masthead--burbuja");
    expect(header).toBeTruthy();
    const img = header!.querySelector<HTMLImageElement>(".auth-burbuja-brand img.auth-burbuja-img");
    expect(img!.getAttribute("src")).toMatch(/pearl-home/);
    expect(img!.getAttribute("alt")).toBe("");
    expect(img!.closest("[aria-hidden='true']")).toBeTruthy();
    // Ni la Perla con rostro anterior ni la orbe de Vita.
    expect(header!.querySelector("img[src*='perla-iris'], .perla-orb")).toBeNull();
    expect(screen.getByText("Agentic Wellness IA")).toBeTruthy();
    expect(screen.getByText("Flujo de prueba").className).toBe("journey-burbuja-caption");
    expect(screen.getByRole("button", { name: "ES" })).toBeTruthy();
    expect(header!.querySelector("h1, h2")).toBeNull();
  });

  it("fuera del cuestionario (bienvenida) conserva la marca de siempre", () => {
    const { container } = render(<PaidJourneyMasthead subtitle="Bienvenida" />);
    expect(container.querySelector(".journey-masthead--burbuja, .auth-burbuja-brand")).toBeNull();
    expect(container.querySelector(".journey-brand img")!.getAttribute("src")).toMatch(/perla-iris/);
    expect(screen.getByText("Bienvenida")).toBeTruthy();
  });
});
