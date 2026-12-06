import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useEffect, useRef, type ReactNode } from "react";
import { WellnessPlan } from "../home/WellnessPlan";
import { WellnessHome } from "../home/WellnessHome";
import {
  getGenerationState,
  requestGeneration,
  setNextFailure,
} from "../generation/generation-store";
import {
  localISODate,
  saveBatteriesCompleted,
  savePlanSnapshot,
  saveProtocolHistory,
  type ProtocolStepId,
} from "../state/wellness-home-store";
import type { MotorDay } from "../calendar/motor-plan-api";

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  openVoice: vi.fn(),
  openTests: vi.fn(),
  goBack: vi.fn(),
  canGoBack: false,
  lang: "es" as "es" | "en",
  motor: { kind: "legacy" } as
    { kind: "legacy" } | { kind: "ready"; day: MotorDay },
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    user: { nombre: "Ana Torres", id: "u1" },
    navigate: state.navigate,
    openVoice: state.openVoice,
    openTests: state.openTests,
    canGoBack: state.canGoBack,
    backTarget: "home",
    goBack: state.goBack,
  }),
}));

vi.mock("../../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../../i18n/en.json");
  const t = (key: string, params?: Record<string, string>) => {
    let text =
      state.lang === "en"
        ? ((english as Record<string, string>)[key] ?? key)
        : key;
    for (const [name, value] of Object.entries(params ?? {})) {
      text = text.replaceAll(`{${name}}`, value);
    }
    return text;
  };
  return { useT: () => t, useI18n: () => ({ t, lang: state.lang }) };
});

vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../../components/LanguageToggle", () => ({
  LanguageToggle: () => <span>lang</span>,
}));

vi.mock("../calendar/useMotorDay", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useMotorDay: () => state.motor,
}));

// Ionic overlays need a DOM portal in the browser; emulate their open lifecycle here.
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
  IonPopover: function Popover({
    isOpen,
    onDidDismiss,
    children,
  }: {
    isOpen: boolean;
    onDidDismiss?: () => void;
    children: ReactNode;
  }) {
    const wasOpen = useRef(false);
    useEffect(() => {
      if (wasOpen.current && !isOpen) onDidDismiss?.();
      wasOpen.current = isOpen;
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog">{children}</div> : null;
  },
}));
const openInbox = () =>
  fireEvent.click(document.querySelector('ion-button[aria-label="Bandeja"]')!);

const ALL: ProtocolStepId[] = [
  "exercise",
  "diet",
  "vitals",
  "emotional",
  "chest",
];

function seedPlan(daysAgo: number) {
  const start = new Date();
  start.setDate(start.getDate() - daysAgo);
  return savePlanSnapshot({
    name: "Ana Torres",
    goal: "bajar",
    startDate: localISODate(start),
    kcal: 1660,
    proteinG: 115,
    carbsG: 201,
    fatG: 44,
    waterMl: 2500,
    totalDays: 365,
    createdAt: new Date().toISOString(),
  });
}

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
  state.lang = "es";
  state.motor = { kind: "legacy" };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WellnessHome (KAN-142)", () => {
  it("muestra el plan, el progreso y los módulos sin datos clínicos retirados", () => {
    seedPlan(9);
    render(<WellnessHome />);
    expect(screen.getByText("Semana 2 de 53")).toBeTruthy();
    expect(screen.getByText("0 / 5")).toBeTruthy();
    expect(screen.getByText(/10 de 365 días/)).toBeTruthy();
    openInbox();
    expect(screen.getByText("0 de 7")).toBeTruthy();
    for (const removed of ["IMC", "HbA1c", "% de grasa"]) {
      expect(screen.queryByText(new RegExp(removed))).toBeNull();
    }
  });

  it("no pasa del día 365", () => {
    seedPlan(400);
    render(<WellnessHome />);
    expect(screen.getByText(/365 de 365 días/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/366/);
  });

  it("abre el Año 365 desde Tu Progreso", () => {
    seedPlan(0);
    render(<WellnessHome />);
    fireEvent.click(screen.getByText("Tu Progreso"));
    expect(state.navigate).toHaveBeenCalledWith("wellness-year");
  });

  it("refleja el estado real de los 5 pasos", () => {
    seedPlan(0);
    saveProtocolHistory({ [localISODate(new Date())]: ALL });
    render(<WellnessHome />);
    expect(screen.getByText("5 / 5")).toBeTruthy();
  });

  it("oculta la tarjeta de cuestionarios al llegar a 7/7", () => {
    seedPlan(0);
    saveBatteriesCompleted(7);
    render(<WellnessHome />);
    openInbox();
    expect(screen.queryByText("Cuestionarios de bienestar")).toBeNull();
  });

  it("lleva a los cuestionarios y a Vita", () => {
    seedPlan(0);
    render(<WellnessHome />);
    openInbox();
    fireEvent.click(screen.getByText("Continuar cuestionarios"));
    expect(state.openTests).toHaveBeenCalled();
    // El orbe abre la conversación. El micrófono del compositor abre la voz.
    const orb = screen.getByLabelText("Abrir conversación con Vita");
    expect(orb.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(orb);
    expect(orb.getAttribute("aria-expanded")).toBe("true");
    expect(state.openVoice).not.toHaveBeenCalled();
    const panel = document.querySelector<HTMLElement>(
      '[data-vita-panel="home"]',
    )!;
    expect(document.querySelectorAll(".vita-entry-trigger")).toHaveLength(0);
    fireEvent.click(within(panel).getByLabelText("Hablar con Vita"));
    expect(state.openVoice).toHaveBeenCalled();
  });

  it("usa el día del plan 365 cuando el Motor está listo (AWA-187)", () => {
    seedPlan(30);
    state.motor = {
      kind: "ready",
      day: {
        today: 31,
        todayLocalDate: localISODate(new Date()),
        status: { state: "active" },
        logStatus: "open",
        streak: 30,
      },
    };
    render(<WellnessHome />);
    expect(screen.getByText(/31 de 365 días/)).toBeTruthy();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    seedPlan(0);
    render(<WellnessHome />);
    expect(screen.getByText("Your Wellness Plan")).toBeTruthy();
    expect(screen.getByText("Continue my plan")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Inbox"));
    expect(screen.getByText("Wellness questionnaires")).toBeTruthy();
  });

  it("muestra tres barras en Inicio y se actualiza sola hasta que aparece la bandeja completa", () => {
    vi.useFakeTimers();
    requestGeneration(seedPlan(0));
    render(<WellnessHome />);

    const generation = screen.getByRole("region", {
      name: "Preparación del plan",
    });
    expect(
      within(generation).getByText("Estamos preparando tu plan"),
    ).toBeTruthy();
    for (const label of ["Ejercicio", "Nutrición", "Bandeja"]) {
      expect(
        generation.querySelector(`ion-progress-bar[aria-label="${label}"]`),
      ).toBeTruthy();
    }
    openInbox();
    const inbox = within(screen.getByRole("region", { name: "Bandeja" }));
    expect(inbox.getByText("Preparando tu bandeja")).toBeTruthy();
    expect(screen.getByText("Tu Plan de Bienestar")).toBeTruthy();

    act(() => vi.advanceTimersByTime(400));
    expect(within(generation).getByText("44%")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.queryByText("Estamos preparando tu plan")).toBeNull();
    expect(inbox.getByText("Te damos la bienvenida")).toBeTruthy();
    expect(inbox.getByText("Tu plan de ejercicio está listo")).toBeTruthy();
    expect(inbox.getByText("Tu plan de nutrición está listo")).toBeTruthy();
    expect(inbox.getByText("Tus cuestionarios")).toBeTruthy();
    expect(
      inbox.getByText("Abre Ejercicio para ver tu primera sesión."),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("region", { name: "Bandeja" })
        .querySelectorAll("time[datetime]"),
    ).toHaveLength(4);
  });

  it("reintenta el fallo desde Inicio sin descartar los mensajes listos", () => {
    vi.useFakeTimers();
    setNextFailure("nutrition");
    requestGeneration(seedPlan(0));
    render(<WellnessHome />);
    act(() => vi.advanceTimersByTime(1600));

    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos preparar tu plan de nutrición",
    );
    expect(screen.getByText("Tus respuestas están guardadas")).toBeTruthy();
    openInbox();
    expect(screen.getByText("Tu plan de ejercicio está listo")).toBeTruthy();
    expect(screen.queryByText("Tu plan de nutrición está listo")).toBeNull();
    fireEvent.click(screen.getByText("Reintentar"));
    expect(getGenerationState()?.attempts).toBe(2);
    expect(screen.getByText("Estamos preparando tu plan")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Tu plan de nutrición está listo")).toBeTruthy();
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("muestra el estado vacío de la bandeja cuando no hay mensajes", () => {
    seedPlan(0);
    render(<WellnessHome />);
    openInbox();
    const inbox = within(screen.getByRole("region", { name: "Bandeja" }));
    expect(inbox.getByText("No tienes mensajes nuevos")).toBeTruthy();
  });
});

describe("Módulos del nuevo Inicio", () => {
  it("muestra Nutrición, Medicamentos, Comunidad y SOS", () => {
    seedPlan(0);
    render(<WellnessHome />);
    expect(screen.getByText("Medicamentos")).toBeTruthy();
    expect(screen.getByText("Comunidad")).toBeTruthy();
    expect(screen.getAllByText("SOS").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Medicamentos"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    fireEvent.click(screen.getByText("Comunidad"));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
  });

  it("el menú Más opciones abre Comunidad y Medicamentos", () => {
    seedPlan(0);
    render(<WellnessHome />);
    fireEvent.click(screen.getByLabelText("Más opciones"));
    const menu = screen.getByRole("dialog");
    fireEvent.click(within(menu).getByText("Control de medicamentos"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    fireEvent.click(screen.getByLabelText("Más opciones"));
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Comunidad"));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
  });
});

describe("Resumen del plan", () => {
  it("conserva los destinos de protocolo, nutrición, actividad y evaluación", () => {
    // Llegada desde Inicio: el volver común (aw-ux-base) usa el historial.
    state.canGoBack = true;
    seedPlan(0);
    render(<WellnessPlan />);
    fireEvent.click(screen.getByText("Continuar mi plan"));
    expect(state.navigate).toHaveBeenLastCalledWith("protocol");
    fireEvent.click(screen.getByText("Actividad"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-exercise");
    fireEvent.click(screen.getByText("Evaluación"));
    expect(state.openTests).toHaveBeenCalled();
    fireEvent.click(screen.getAllByText("Nutrición")[0]);
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-diet");
    fireEvent.click(screen.getByLabelText("Volver a Inicio"));
    expect(state.goBack).toHaveBeenCalled();
    state.canGoBack = false;
  });
  it("tiene titular propio y no repite el saludo de Inicio", () => {
    seedPlan(0);
    render(<WellnessPlan />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tu Plan de Bienestar");
    expect(screen.queryByText(/¡Hola/)).toBeNull();
    // La tarjeta no repite el titular: informa del día (o del objetivo).
    expect(document.getElementById("wh-plan-title")?.textContent).not.toContain("Tu Plan de Bienestar");
  });
  it("abre Medicamentos y Comunidad como módulos habilitados (KAN-135)", () => {
    seedPlan(0);
    render(<WellnessPlan />);
    fireEvent.click(screen.getByText("Medicamentos"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    fireEvent.click(screen.getByText("Comunidad"));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
    // Sin "Reto del día": la copia de Comunidad ya no promete retos.
    expect(screen.queryByText(/Retos/)).toBeNull();
  });
});
