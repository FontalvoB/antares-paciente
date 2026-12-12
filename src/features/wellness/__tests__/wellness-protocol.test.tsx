import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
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

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
}));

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
const focusCard = (name: string) =>
  within(screen.getByRole("region", { name, current: "step" }));
const panelFor = (button: HTMLElement) => {
  const panel = document.getElementById(button.getAttribute("aria-controls")!);
  if (!panel) throw new Error("El control no tiene un panel asociado");
  return panel;
};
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
    const chest = row("Cofre");
    const panel = panelFor(chest);
    expect(panel.hasAttribute("inert")).toBe(true);
    fireEvent.click(chest);
    expect(panel.hasAttribute("inert")).toBe(false);
    expect(
      within(panel).getByText("0 de 4 pasos para abrir el cofre"),
    ).toBeTruthy();
    expect(screen.queryByText("Abrir cofre")).toBeNull();
  });

  it("una sola acción principal, cuyo verbo lleva a la acción del paso", () => {
    render(<WellnessProtocol />);
    const primary = [
      ...document.querySelectorAll("ion-button.pr-primary-btn"),
    ].filter((button) => !button.closest("[inert]"));
    expect(primary).toHaveLength(1);
    expect(primary[0]).toBe(focusCard("Ejercicio").getByText("Empezar sesión"));
    expect(screen.getByText("Ahora · Paso 1 de 5")).toBeTruthy();
    expect(screen.queryByText(/Marcar como hecho|Abrir módulo/)).toBeNull();
    fireEvent.click(primary[0]);
    expect(state.navigate).toHaveBeenCalledWith("wellness-exercise");
    // Navegar no completa el paso: se completa haciendo la sesión.
    expect(doneCount("0 de 5 pasos")).toBe(true);
  });

  it("cada paso pendiente lleva su verbo en la línea del día", () => {
    render(<WellnessProtocol />);
    fireEvent.click(row("Dieta"));
    fireEvent.click(screen.getByText("Registrar comida"));
    expect(state.navigate).toHaveBeenCalledWith("wellness-diet");
  });

  it("vitales se confirma a mano con «Ya lo hice», nunca de un toque", () => {
    saveProtocolHistory({ [TODAY()]: ["exercise", "diet"] });
    render(<WellnessProtocol />);
    const vitals = focusCard("Vitales");
    expect(vitals.getByText("Medir ahora")).toBeTruthy();
    fireEvent.click(vitals.getByText("Ya lo hice"));
    expect(doneCount("2 de 5 pasos")).toBe(true);
    fireEvent.click(vitals.getByText("Sí, ya lo hice"));
    expect(doneCount("3 de 5 pasos")).toBe(true);
    expect(state.toast).toHaveBeenCalledWith("+10 puntos", "ok");
    expect(
      screen.getByRole("heading", {
        name: "Te falta 1 paso para abrir tu cofre",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("status", { name: "" }).textContent).toMatch(
      /Vitales hecho\. Te falta 1 paso para abrir tu cofre\./,
    );
  });

  it("explica por qué importa el paso solo cuando se pide", () => {
    render(<WellnessProtocol />);
    const toggle = screen.getByRole("button", { name: /Por qué importa/ });
    const panel = panelFor(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hasAttribute("inert")).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hasAttribute("inert")).toBe(false);
    expect(
      within(panel).getByText("Moverte un poco cada día crea hábito."),
    ).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hasAttribute("inert")).toBe(true);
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
    const chest = focusCard("Tu cofre está listo");
    expect(panelFor(row("Cofre")).hasAttribute("inert")).toBe(true);
    fireEvent.click(chest.getByText("Abrir cofre"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(doneCount("5 de 5 pasos")).toBe(true);
    expect(screen.getByText(/puntos del cofre/)).toBeTruthy();
    expect(screen.getByText("Cofre abierto hoy. Vuelve mañana.")).toBeTruthy();
    expect(screen.queryByText("Abrir cofre")).toBeNull();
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
