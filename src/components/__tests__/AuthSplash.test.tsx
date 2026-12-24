import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AuthSplash } from "../AuthSplash";

// La carga del arranque/sesión debe mostrar la misma Burbuja sin rostro que el
// acceso, no la Perla con ojos de `BrandWordmark` (regresión 2026-12-10).
vi.mock("../BrandWordmark", () => ({
  BrandWordmark: () => <div data-testid="legacy-wordmark" />,
}));
vi.mock("@ionic/react", () => ({
  IonSpinner: ({ name }: { name?: string }) => <span data-testid="spinner" data-name={name} />,
}));

afterEach(cleanup);

describe("AuthSplash", () => {
  it("muestra la Burbuja del acceso (héroe, decorativa) con el nombre y el spinner", () => {
    const { container } = render(<AuthSplash />);
    expect(container.querySelector(".screen.auth.auth-perla.auth-splash")).toBeTruthy();
    const brand = container.querySelector(".auth-burbuja-brand");
    expect(brand).toBeTruthy();
    expect(brand!.classList.contains("is-compact")).toBe(false);
    const img = container.querySelector<HTMLImageElement>("img.auth-burbuja-img");
    expect(img!.getAttribute("src")).toMatch(/pearl-home/);
    expect(img!.getAttribute("alt")).toBe("");
    expect(img!.closest("[aria-hidden='true']")).toBeTruthy();
    expect(screen.getByText("Vita by Antares")).toBeTruthy();
    expect(screen.getByText("Agentic Wellness AI").className).toBe("auth-burbuja-descriptor");
    expect(screen.getByTestId("spinner").dataset.name).toBe("crescent");
    expect(screen.queryByTestId("legacy-wordmark")).toBeNull();
    expect(container.querySelector(".perla-orb, .auth-logo")).toBeNull();
  });
});
