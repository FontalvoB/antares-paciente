import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../services/haptics", () => ({ light: vi.fn() }));
vi.mock("../../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string) => key, lang: "es" }) }));
import { HomeVitaCloud } from "../HomeVitaCloud";
import { light } from "../../../../services/haptics";

describe("HomeVitaCloud: avisos de Vita", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("alterna fecha y actividades confirmadas y vuelve a la fecha al cambiar el día", () => {
    const props = { localDate: "2026-12-14", suggestion: null, loading: false, expanded: false, onOpen: vi.fn() };
    const view = render(<HomeVitaCloud {...props} steps={null} />);
    expect(view.container.querySelector("time")?.dateTime).toBe(props.localDate);
    expect(view.container.querySelector(".hm2-day-toggle")).toBeNull();

    view.rerender(<HomeVitaCloud {...props} steps={{ value: 3, goal: 5 }} />);
    fireEvent.click(view.getByText("Mostrar actividades completadas"));
    expect(view.getByText("3/5")).toBeTruthy();
    expect(view.container.querySelectorAll('.hm2-day-bar[data-lit="true"]')).toHaveLength(3);
    view.rerender(<HomeVitaCloud {...props} steps={{ value: 4, goal: 5 }} />);
    expect(view.getByText("4/5")).toBeTruthy();
    view.rerender(<HomeVitaCloud {...props} localDate="2026-12-15" steps={{ value: 0, goal: 5 }} />);
    expect(view.container.querySelector("time")?.dateTime).toBe("2026-12-15");
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("la nube de llamada activa restaura la llamada", () => {
    const onOpen = vi.fn();
    const view = render(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={onOpen}
      activeCallLabel="Vita te escucha" blocked inView={false} />);
    expect(view.getByText("Vita te escucha").closest(".hm2-bubble-slot")).not.toBeNull();
    fireEvent.click(view.getByText("Restaurar llamada"));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("no monta skeleton ni muestra el aviso ask", () => {
    vi.useFakeTimers();
    const props = { expanded: false, onOpen: vi.fn() };
    const view = render(<HomeVitaCloud {...props} suggestion={null} loading />);
    expect(view.container.querySelector("ion-skeleton-text")).toBeNull();
    view.rerender(<HomeVitaCloud {...props} loading={false} suggestion={{ id: "ask", text: "¿En qué te ayudo hoy?" }} />);
    act(() => vi.advanceTimersByTime(301_200));
    expect(view.container.querySelector(".hm2-bubble")).toBeNull();
    expect(view.container.querySelector(".hm2-bubble-slot")).toBeNull();
  });

  it("reserva espacio debajo de la fila observada y desactiva el aviso al abrir un modal", () => {
    vi.useFakeTimers();
    const props = { intro: { text: "Saludo de Vita", startVoice: vi.fn() }, suggestion: null,
      loading: false, expanded: false, onOpen: vi.fn() };
    const view = render(<HomeVitaCloud {...props} />);
    const row = view.container.querySelector(".hm2-head-row");
    expect(view.container.querySelector(".hm2-bubble-slot")).toBeNull();
    act(() => vi.advanceTimersByTime(1200));
    const bubble = view.getByText("Saludo de Vita").closest(".hm2-bubble")!;
    expect(row?.nextElementSibling).toBe(bubble.closest(".hm2-bubble-space"));
    view.rerender(<HomeVitaCloud {...props} blocked />);
    expect(bubble.hasAttribute("inert")).toBe(true);
  });

  it("después de 9 s de intro deja espacio al primer tip y solo da una señal háptica al llegar el segundo", () => {
    vi.useFakeTimers();
    const intro = { text: "Presentación Vita", startVoice: vi.fn() };
    const props = { intro, loading: false, expanded: false, onOpen: vi.fn() };
    const view = render(<HomeVitaCloud {...props} suggestion={{ id: "next-step", text: "Primer aviso" }} />);
    act(() => vi.advanceTimersByTime(1200));
    expect(view.getByText("Presentación Vita")).toBeTruthy();
    act(() => vi.advanceTimersByTime(9000));
    act(() => vi.advanceTimersByTime(800));
    expect(view.getByText("Primer aviso")).toBeTruthy();
    expect(light).not.toHaveBeenCalled();

    view.rerender(<HomeVitaCloud {...props} suggestion={{ id: "water", text: "Segundo aviso" }} />);
    act(() => vi.advanceTimersByTime(800));
    expect(view.getByText("Segundo aviso")).toBeTruthy();
    expect(light).toHaveBeenCalledTimes(1);
    view.rerender(<HomeVitaCloud {...props} suggestion={{ id: "paused", text: "Tercer aviso" }} />);
    act(() => vi.advanceTimersByTime(800));
    expect(light).toHaveBeenCalledTimes(1);
  });

  it("descarta la intro y da paso al tip sin descartar la sugerencia", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const view = render(<HomeVitaCloud expanded={false} loading={false} onOpen={vi.fn()} onDismiss={onDismiss}
      intro={{ text: "Introducción para descartar", startVoice: vi.fn() }} suggestion={{ id: "day-done", text: "Otro aviso" }} />);
    act(() => vi.advanceTimersByTime(1200));
    const greeting = view.container.querySelector(".hm2-head-row [tabindex]");
    fireEvent.keyDown(view.getByText("Introducción para descartar"), { key: "Escape" });
    expect(document.activeElement).toBe(greeting);
    act(() => vi.advanceTimersByTime(800));
    expect(view.getByText("Otro aviso")).toBeTruthy();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
