import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PaidJourneyMasthead } from "../PaidJourneyMasthead";

vi.mock("../../../../components/LanguageToggle", () => ({
  LanguageToggle: () => <button type="button">ES</button>,
}));

afterEach(cleanup);

describe("PaidJourneyMasthead", () => {
  it("en el cuestionario usa a Vita, el nombre, la etiqueta de prueba y el idioma", () => {
    const { container } = render(<PaidJourneyMasthead subtitle="Flujo de prueba" variant="questionnaire" />);
    const header = container.querySelector("header.journey-masthead--burbuja");
    expect(header).toBeTruthy();
    const img = header!.querySelector<HTMLImageElement>(".auth-burbuja-brand img.auth-burbuja-img");
    expect(img!.getAttribute("src")).toMatch(/vita-home/);
    expect(img!.getAttribute("alt")).toBe("");
    expect(img!.closest("[aria-hidden='true']")).toBeTruthy();
    // La orbe interactiva no va en la cabecera.
    expect(header!.querySelector("img[src*='perla-iris'], .perla-orb")).toBeNull();
    expect(screen.getByText("Vita by Antares")).toBeTruthy();
    expect(screen.getByText("Flujo de prueba").className).toBe("journey-burbuja-caption");
    expect(screen.getByRole("button", { name: "ES" })).toBeTruthy();
    expect(header!.querySelector("h1, h2")).toBeNull();
  });

  it("fuera del cuestionario (bienvenida) conserva la marca de siempre", () => {
    const { container } = render(<PaidJourneyMasthead subtitle="Bienvenida" />);
    expect(container.querySelector(".journey-masthead--burbuja, .auth-burbuja-brand")).toBeNull();
    expect(container.querySelector(".journey-brand img")!.getAttribute("src")).toMatch(/brand\/vita\/vita-800/);
    expect(screen.getByText("Bienvenida")).toBeTruthy();
  });
});
