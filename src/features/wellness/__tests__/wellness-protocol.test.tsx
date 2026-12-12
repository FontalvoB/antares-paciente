import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { WellnessProtocol } from "../protocol/WellnessProtocol";
import {
  localISODate,
  savePlanSnapshot,
  saveProtocolHistory,
  type ProtocolStepId,
} from "../state/wellness-home-store";

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    user: { nombre: "Ana Torres", id: "u1" },
    navigate: state.navigate,
    showToast: state.toast,
  }),
}));

vi.mock("../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) => {
    let text = key;
    for (const [name, value] of Object.entries(params ?? {})) {
      text = text.replaceAll(`{${name}}`, value);
    }
    return text;
  };
  return { useT: () => t, useI18n: () => ({ t, lang: "es" as const }) };
});

vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const TODAY = () => localISODate(new Date());
const FIRST_FOUR: ProtocolStepId[] = [
  "exercise",
  "diet",
  "vitals",
  "emotional",
];

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
  savePlanSnapshot({
    name: "Ana Torres",
    goal: "bajar",
    startDate: TODAY(),
    kcal: 1660,
    proteinG: 115,
    carbsG: 201,
    fatG: 44,
    waterMl: 2500,
    totalDays: 365,
    createdAt: new Date().toISOString(),
  });
});

const doneCount = (text: string) => screen.getAllByText(text).length > 0;
const row = (label: string) =>
  screen
    .getAllByRole("button")
    .find(
      (node) =>
        node.classList.contains("pr-step-row") &&
        node.textContent?.startsWith(label),
    ) as HTMLElement;

describe("WellnessProtocol (rediseño)", () => {
  it("muestra los 5 pasos en orden, el estado y el cofre bloqueado", () => {
    render(<WellnessProtocol />);
    expect(doneCount("0 de 5 pasos")).toBe(true);
    expect(screen.getByText("Empieza tu día")).toBeTruthy();
    expect(screen.getByText("Primer paso: Ejercicio")).toBeTruthy();
    const steps = [...document.querySelectorAll(".pr-step")];
    expect(steps).toHaveLength(5);
    expect(steps.map((node) => node.className)).toEqual([
      expect.stringContaining("is-next"),
      expect.stringContaining("is-todo"),
      expect.stringContaining("is-todo"),
      expect.stringContaining("is-todo"),
      expect.stringContaining("is-locked"),
    ]);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "0",
    );
    // El cofre bloqueado dice qué falta, con nombres.
    expect(
      screen.getByText("Te faltan Ejercicio, Dieta, Vitales y Emocional"),
    ).toBeTruthy();
    fireEvent.click(row("Cofre"));
    expect(
      screen.getByText("Se abre cuando completes los 4 pasos del día."),
    ).toBeTruthy();
  });

  it("una sola acción principal, que nombra el paso de ahora", () => {
    render(<WellnessProtocol />);
    const primary = () =>
      document.querySelectorAll("ion-button.pr-primary-btn");
    expect(primary()).toHaveLength(1);
    expect(primary()[0].getAttribute("aria-label")).toBe(
      "Marcar como hecho: Ejercicio",
    );
    expect(screen.getByText("Ahora · Paso 1 de 5")).toBeTruthy();

    fireEvent.click(primary()[0]);
    expect(doneCount("1 de 5 pasos")).toBe(true);
    expect(state.toast).toHaveBeenCalledWith("+10 puntos", "ok");
    expect(primary()).toHaveLength(1);
    expect(primary()[0].getAttribute("aria-label")).toBe(
      "Marcar como hecho: Dieta",
    );
    expect(screen.getByText("Te faltan 3 pasos para abrir tu cofre")).toBeTruthy();
    expect(screen.getByRole("status", { name: "" }).textContent).toMatch(
      /Ejercicio hecho\. Te faltan 3 pasos para abrir tu cofre\./,
    );
  });

  it("la versión reducida del ejercicio también cuenta", () => {
    render(<WellnessProtocol />);
    fireEvent.click(screen.getByText("Hice la versión reducida"));
    expect(doneCount("1 de 5 pasos")).toBe(true);
  });

  it("lleva al módulo del paso desde la tarjeta de ahora", () => {
    render(<WellnessProtocol />);
    fireEvent.click(screen.getByText("Ir a Ejercicio"));
    expect(state.navigate).toHaveBeenCalledWith("wellness-exercise");
  });

  it("explica por qué importa el paso solo cuando se pide", () => {
    render(<WellnessProtocol />);
    const toggle = screen.getByRole("button", { name: /Por qué importa/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById("pr-focus-why")?.hidden).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById("pr-focus-why")?.hidden).toBe(false);
  });

  it("el chequeo emocional completa el paso con la cara elegida", () => {
    render(<WellnessProtocol />);
    fireEvent.click(row("Emocional"));
    fireEvent.click(screen.getByText("Bien"));
    expect(doneCount("1 de 5 pasos")).toBe(true);
  });

  it("abre el cofre solo con los 4 pasos, sin diálogo y una sola vez", () => {
    saveProtocolHistory({ [TODAY()]: FIRST_FOUR });
    render(<WellnessProtocol />);
    expect(screen.getAllByText("Tu cofre está listo").length).toBeGreaterThan(
      0,
    );
    fireEvent.click(screen.getByText("Abrir mi cofre"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(doneCount("5 de 5 pasos")).toBe(true);
    expect(screen.getByText(/puntos del cofre/)).toBeTruthy();
    expect(screen.getByText("Cofre abierto hoy. Vuelve mañana.")).toBeTruthy();
    expect(screen.queryByText("Abrir mi cofre")).toBeNull();
  });

  it("celebra el día completo cuando están los 5 pasos", () => {
    saveProtocolHistory({
      [TODAY()]: ["exercise", "diet", "vitals", "emotional", "chest"],
    });
    render(<WellnessProtocol />);
    expect(screen.getByText("¡Lo lograste!")).toBeTruthy();
    expect(screen.getByText(/bonus de cierre/)).toBeTruthy();
  });

  it("delega el volver en la barra común (aw-ux-base)", () => {
    render(<WellnessProtocol />);
    expect(screen.queryByLabelText("Volver al inicio")).toBeNull();
  });
});
