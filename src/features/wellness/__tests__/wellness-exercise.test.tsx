import { persistRequestLanguage } from "../../../utils/requestLanguage";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { I18nProvider } from "../../../i18n/I18nContext";
import { WellnessExercise } from "../exercise/WellnessExercise";
import { localISODate } from "../state/wellness-home-store";

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ user: null, navigate: vi.fn(), showToast: vi.fn() }),
}));

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
}));

vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const sessionKey = "wellness.exercise.session.v1";
const restMessage = "Hoy descansas";

function renderExercise() {
  return render(
    <I18nProvider>
      <WellnessExercise />
    </I18nProvider>,
  );
}

function changeIonicControl(control: Element, detail: object) {
  fireEvent(control, new CustomEvent("ionChange", { detail, bubbles: true }));
}

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WellnessExercise", () => {
  it.each([["es", "Contenido general de bienestar. Antes de empezar o cambiar tu rutina de ejercicio, consulta a un profesional de la salud. Si sientes dolor intenso o mareo, detén la actividad."], ["en", "General wellness content. Before starting or changing your exercise routine, check with a health professional. If you feel intense pain or dizziness, stop the activity."]] as const)(
    "muestra el aviso permanente en %s",
    (lang, expected) => {
    persistRequestLanguage(lang);
    renderExercise();
      expect(screen.getByRole("note").textContent).toBe(expected);
    },
  );
  it("muestra las cuatro tarjetas del plan del día", () => {
    const { container } = renderExercise();
    const cards = container.querySelectorAll(".ex-items > li");
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(within(card as HTMLElement).getByRole("heading", { level: 3 })).toBeTruthy();
      expect(within(card as HTMLElement).getByRole("button", { name: "Cómo se hace" }).getAttribute("aria-expanded")).toBe("false");
    }
    expect(screen.getByText("Empezar sesión guiada")).toBeTruthy();
  });

  it("muestra un aviso de descanso al indicar dolor 7", () => {
    renderExercise();
    fireEvent.click(screen.getByText("¿Algo te molesta hoy?"));
    fireEvent(document.querySelector(".ex-check ion-range")!, new CustomEvent("ionInput", { detail: { value: 7 }, bubbles: true }));

    expect(document.querySelector(".ex-hero-note")?.textContent).toContain("Descansa dos días");
    expect(screen.getByText(restMessage)).toBeTruthy();
    expect(screen.queryByText("Empezar sesión guiada")).toBeNull();
  });

  it("muestra un aviso de descanso al indicar mareo", () => {
    renderExercise();
    fireEvent.click(screen.getByText("¿Algo te molesta hoy?"));
    changeIonicControl(screen.getByText("Siento mareo"), { checked: true });

    expect(document.querySelector(".ex-hero-note")?.textContent).toContain("Hoy no hagas ejercicio");
    expect(screen.getByText(restMessage)).toBeTruthy();
    expect(screen.queryByText("Empezar sesión guiada")).toBeNull();
  });

  it("mantiene la sesión local hecha al volver el mismo día y permite empezar al día siguiente", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 10));
    localStorage.setItem("wellness.exercise.pending.v1", JSON.stringify({ date: localISODate(new Date()) }));
    const view = renderExercise();
    fireEvent.click(screen.getByText("Empezar sesión guiada"));
    expect(screen.getByRole("timer").textContent).toMatch(/\d+:\d{2}/);
    expect(screen.getByText("Ejercicio 1 de 4")).toBeTruthy();

    function completeTimer() {
      const current = JSON.parse(localStorage.getItem(sessionKey)!);
      vi.setSystemTime(current.endAt);
      act(() => vi.advanceTimersByTime(500));
    }
    for (const step of [2, 3, 4]) {
      completeTimer();
      fireEvent.click(screen.getByText("Siguiente ejercicio"));
      expect(screen.getByText(`Ejercicio ${step} de 4`)).toBeTruthy();
    }

    expect(window.localStorage.getItem("wellness.protocol.v1")).toBeNull();
    completeTimer();
    fireEvent.click(screen.getByText("Terminar sesión"));
    expect(screen.getByRole("heading", { name: "¡Sesión hecha!" })).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem("wellness.protocol.v1") ?? "{}")).toEqual({
      [localISODate(new Date())]: ["exercise"],
    });
    expect(window.localStorage.getItem(sessionKey)).toBeNull();
    fireEvent.click(screen.getByText("Ir al inicio"));
    view.unmount();

    const reopened = renderExercise();
    expect(screen.getByText("Sesión hecha")).toBeTruthy();
    expect(reopened.container.querySelector(".ex-week-day.is-today.is-done")).toBeTruthy();
    expect(screen.queryByText("Empezar sesión guiada")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Cómo se hace" })[0]);
    expect(reopened.container.querySelector(".ex-item .ex-primary")).toBeNull();
    reopened.unmount();

    vi.setSystemTime(new Date(2026, 11, 13, 10));
    renderExercise();
    expect(screen.getByText("Empezar sesión guiada")).toBeTruthy();
  });

  it("restaura el tiempo en pausa y detiene el cronómetro en cero", () => {
    vi.useFakeTimers();
    window.localStorage.setItem(sessionKey, JSON.stringify({
      date: localISODate(new Date()),
      index: 1,
      remaining: 2,
      endAt: null,
      paused: true,
      running: true,
    }));
    renderExercise();
    // La sesión guardada no se abre sola: el héroe ofrece retomarla.
    fireEvent.click(screen.getByText("Retomar · ejercicio 2 de 4"));
    expect(screen.getByText("Ejercicio 2 de 4")).toBeTruthy();
    expect(within(screen.getByRole("timer")).getByText("0:02")).toBeTruthy();
    expect(screen.getByText("En pausa")).toBeTruthy();

    fireEvent.click(screen.getByText("Continuar"));
    act(() => vi.advanceTimersByTime(3000));
    expect(within(screen.getByRole("timer")).getByText("0:00")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
    // En cero no avanza solo: la acción principal pasa a «Siguiente ejercicio».
    expect(screen.getByText("¡Listo!")).toBeTruthy();
    fireEvent.click(screen.getByText("Siguiente ejercicio"));
    expect(screen.getByText("Ejercicio 3 de 4")).toBeTruthy();
  });
});
