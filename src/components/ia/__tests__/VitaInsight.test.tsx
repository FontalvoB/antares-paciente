import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VitaInsight } from "..";

let reduce = false;
const listeners = new Set<() => void>();
beforeEach(() => {
  reduce = false;
  listeners.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query === "(prefers-reduced-motion: reduce)" ? reduce : false; },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("VitaInsight (AWA-204)", () => {
  it("usa el export del orbe 80:1188 a tamaño de diseño, decorativo", () => {
    const { container } = render(
      <VitaInsight primaryAction={{ label: "Añadir", onClick: () => undefined }}>
        <p>Creatina a las 17:00</p>
      </VitaInsight>,
    );
    const pearl = container.querySelector<HTMLImageElement>(".ia-aura-leading img.ia-aura-pearl");
    expect(pearl).toBeTruthy();
    expect(pearl!.getAttribute("src")).toMatch(/vita-insight-pearl@3x/);
    // 195 px a 3× = 65 pt: esfera de 32 pt + halo que desborda la caja.
    expect(pearl!.getAttribute("width")).toBe("65");
    expect(pearl!.getAttribute("height")).toBe("65");
    expect(pearl!.getAttribute("alt")).toBe("");
    expect(pearl!.closest("[aria-hidden='true']")).toBeTruthy();
    // Ya no es la orbe con ojos de la app.
    expect(container.querySelector(".perla-orb, [class*='perla']")).toBeNull();
    expect(screen.getByText("Añadir").closest("ion-button")).toBeTruthy();
  });

  it("la variante destello no lleva la orbe", () => {
    const { container } = render(<VitaInsight leading="sparkle">texto</VitaInsight>);
    expect(container.querySelector(".ia-aura-pearl")).toBeNull();
  });

  it("la orbe respira en reposo y queda estática si reduced motion se activa con la tarjeta montada", () => {
    const { container } = render(<VitaInsight>texto</VitaInsight>);
    const pearl = () => container.querySelector<HTMLImageElement>(".ia-aura-pearl")!;
    expect(pearl().dataset.breathing).toBe("on");

    act(() => {
      reduce = true;
      listeners.forEach(fn => fn());
    });
    expect(pearl().dataset.breathing).toBe("off");
    // Sin escala residual: transform vacío o identidad.
    expect(pearl().style.transform).toMatch(/^(none|)$/);
  });

  it("con reduced motion desde el inicio la orbe no respira", () => {
    reduce = true;
    const { container } = render(<VitaInsight>texto</VitaInsight>);
    const pearl = container.querySelector<HTMLImageElement>(".ia-aura-pearl")!;
    expect(pearl.dataset.breathing).toBe("off");
    expect(pearl.style.transform).toMatch(/^(none|)$/);
  });
});
