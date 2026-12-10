/**
 * AWA-215 + AWA-219: "Para ahora" se fija encogido arriba al hacer scroll, y
 * sección real de Comunidad (publicación relevante, próximos eventos de clubes
 * y entrada permanente).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render as renderComponent, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useRef, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { WellnessHome } from "../home/WellnessHome";
import type { HomeCommunityHighlight } from "../../../graphql/community";
import type { HomeCommunityEvent } from "../home/useHomeCommunityEvents";
import { takeCommunityClubEventsHint, takeCommunityPostHint } from "../../../utils/community-home-hint";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  showToast: vi.fn(),
  account: null as string | null,
  highlight: null as HomeCommunityHighlight | null,
  events: null as HomeCommunityEvent[] | null,
  supplements: null as { dosesToday: number } | null,
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    user: { nombre: "Ana Torres", id: "u1" },
    navigate: state.navigate,
    openVoice: vi.fn(),
    openTests: vi.fn(),
    openPanic: vi.fn(),
    showToast: state.showToast,
    canGoBack: false,
    backTarget: "home",
    goBack: vi.fn(),
    authLoading: false,
  }),
}));
vi.mock("../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" }) };
});
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../calendar/useMotorDay", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useMotorDay: () => ({ kind: "legacy" }),
}));
vi.mock("../calendar/motor-plan-api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  motorPlanUserId: () => state.account,
}));
vi.mock("../protocol/useProtocolRewards", () => ({
  useProtocolRewards: () => ({ account: null, unavailable: false, refresh: () => undefined }),
}));
vi.mock("../home/useHomeNutritionIntake", () => ({ useHomeNutritionIntake: () => null }));
vi.mock("../home/useHomeCommunityHighlight", () => ({
  useHomeCommunityHighlight: (owner: string | null) => owner ? state.highlight : null,
}));
vi.mock("../home/useHomeCommunityEvents", () => ({
  useHomeCommunityEvents: (owner: string | null) => owner ? state.events : null,
}));
vi.mock("../home/useSupplementsToday", () => ({ useSupplementsToday: () => state.supplements }));
vi.mock("../../../hooks/useNotifications", () => ({
  useNotifications: () => ({
    notifications: [], unreadCount: 0, isLoading: false, isError: false, error: null,
    markAsRead: vi.fn(), markAllAsRead: vi.fn(), refresh: vi.fn(),
  }),
}));
vi.mock("../supplements/SupplementsSheet", () => ({
  SupplementsSheet: ({ isOpen }: { isOpen: boolean }) => isOpen ? <div role="dialog" aria-label="Suplementos" /> : null,
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonRefresher: () => null,
  IonList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonItem: ({ button, onClick, children, "aria-label": label }: {
    button?: boolean; onClick?: () => void; children: ReactNode; "aria-label"?: string;
  }) => button ? <button type="button" aria-label={label} onClick={onClick}>{children}</button> : <div>{children}</div>,
  IonLabel: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonModal: function Modal({ isOpen, children, onDidDismiss, "aria-labelledby": labelledBy, "aria-label": label }: {
    isOpen: boolean; children: ReactNode; onDidDismiss?: () => void; "aria-labelledby"?: string; "aria-label"?: string;
  }) {
    const wasOpen = useRef(false);
    useEffect(() => {
      const dismissed = wasOpen.current && !isOpen;
      wasOpen.current = isOpen;
      if (dismissed) onDidDismiss?.();
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog" aria-labelledby={labelledBy} aria-label={label}>{children}</div> : null;
  },
  IonPopover: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
}));

const ACCOUNT = "acct-home";
const POST: HomeCommunityHighlight = {
  id: "30303030-3030-4030-8030-303030303030",
  excerpt: "Comparte tu meta de la semana.",
  authorName: "Equipo de bienestar",
  publishedAt: "2026-12-09T13:00:00Z",
  imageUrl: "https://example.invalid/featured.webp",
  pinned: false,
};
const EVENTS: HomeCommunityEvent[] = [
  {
    id: "11111111-1111-4111-8111-111111111111", clubId: "22222222-2222-4222-8222-222222222222",
    clubName: "Club Caminantes", title: "Caminata del sábado", startsAt: "2027-01-09T14:00:00Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333333", clubId: "44444444-4444-4444-8444-444444444444",
    clubName: "Club Cocina", title: "Taller de desayunos", startsAt: "2027-01-12T23:30:00Z",
  },
];

let queryClient: QueryClient;
function render() {
  return renderComponent(<WellnessHome />, {
    // Sin animaciones: evitan AbortError de WAAPI en happy-dom al quitar la tira.
    wrapper: ({ children }) => (
      <MotionConfig skipAnimations><QueryClientProvider client={queryClient}>{children}</QueryClientProvider></MotionConfig>
    ),
  });
}
/** IntersectionObserver controlado: la prueba decide dónde quedó la fila de "Para ahora". */
const observers: { callback: IntersectionObserverCallback; targets: Element[]; options?: IntersectionObserverInit }[] = [];
class FakeIntersectionObserver {
  private readonly entry: (typeof observers)[number];
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.entry = { callback, targets: [], options };
    observers.push(this.entry);
  }
  observe(target: Element) { this.entry.targets.push(target); }
  unobserve() {}
  disconnect() { this.entry.targets = []; }
  takeRecords() { return []; }
}
/** Mueve la fila: "arriba" (salió por el borde superior), "visible" o "abajo" (aún bajo el pliegue). */
function placeRail(where: "above" | "visible" | "below") {
  const rail = document.querySelector(".hm2-for-today")!;
  const observer = observers.find((item) => item.targets.includes(rail));
  expect(observer).toBeTruthy();
  const rootTop = 72;
  const bottom = where === "above" ? 20 : where === "visible" ? 300 : 1400;
  act(() => observer!.callback([{
    target: rail,
    isIntersecting: where === "visible",
    boundingClientRect: { top: bottom - 170, bottom } as DOMRectReadOnly,
    rootBounds: { top: rootTop } as DOMRectReadOnly,
  } as IntersectionObserverEntry], {} as IntersectionObserver));
}
const strip = () => screen.queryByRole("navigation", { name: "Atajos directos" });
const stripLabels = () => [...strip()!.querySelectorAll("[data-for-today-compact]")].map((chip) => chip.textContent);
const forToday = () => within(screen.getByRole("region", { name: "Para ahora" }));
/** Lo que deja un acceso: la pantalla destino y la pestaña de Nutrición en la URL. */
function destinationOf(button: Element) {
  window.history.replaceState(null, "", "/");
  state.navigate.mockClear();
  fireEvent.click(button);
  return { navigate: state.navigate.mock.calls, search: window.location.search };
}
const communitySection = () => document.getElementById("hm2-community-title")?.closest("section") ?? null;
/** Misma fecha (dd/mm/aaaa) y hora local que la tarjeta, sin depender de la zona horaria del runner. */
const when = (iso: string) => {
  const instant = new Date(iso);
  return `${formatDateForDisplay(toLocalISODate(instant))} · ${instant.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`;
};

beforeEach(() => {
  cleanup();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  window.localStorage.clear();
  vi.clearAllMocks();
  state.account = null;
  state.highlight = null;
  state.events = null;
  state.supplements = null;
  takeCommunityPostHint(null);
  takeCommunityClubEventsHint(null);
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Para ahora fijo y encogido en Inicio (AWA-215)", () => {
  it("sin scroll no repite la fila ni muestra los atajos sueltos de emergencia, peso o síntomas", () => {
    state.account = ACCOUNT;
    render();
    expect(strip()).toBeNull();
    for (const label of ["Contactos de emergencia", "Registrar peso", "Reportar síntoma"])
      expect(screen.queryByText(label)).toBeNull();
    // Las tarjetas siguen en su sitio, con Dormir en Próximamente y Ver todo.
    expect(forToday().getByLabelText("Registrar comida")).toBeTruthy();
    expect(forToday().getByLabelText("Dormir mejor. Próximamente")).toBeTruthy();
    expect(forToday().getByText("Ver todo")).toBeTruthy();
  });

  it("observa el borde superior menos el alto de la tira y no fija mientras la fila está bajo el pliegue", () => {
    render();
    placeRail("below");
    expect(strip()).toBeNull();
    placeRail("visible");
    expect(strip()).toBeNull();
    const rail = document.querySelector(".hm2-for-today")!;
    expect(observers.find((item) => item.targets.includes(rail))?.options?.rootMargin).toBe("-72px 0px 0px 0px");
  });

  it("al salir por arriba fija el carrusel de accesos disponibles y al volver lo quita", async () => {
    render();
    placeRail("above");
    // Detalle del carrusel en home-for-today-carousel.test.tsx.
    expect(stripLabels().slice(0, 2)).toEqual(["Nutrición", "Ejercicio"]);
    expect(within(strip()!).queryByText("Dormir")).toBeNull();
    expect(strip()!.querySelector("img")?.closest("[aria-hidden='true']")).toBeTruthy();

    placeRail("visible");
    await waitFor(() => expect(strip()).toBeNull());
  });

  it("si la tira se quita con el foco dentro, el foco pasa a la tarjeta equivalente", async () => {
    render();
    placeRail("above");
    const chip = strip()!.querySelector<HTMLElement>("[data-for-today-compact='exercise']")!;
    chip.tabIndex = 0;
    chip.focus();
    expect(document.activeElement).toBe(chip);
    const card = document.querySelector<HTMLElement>("[data-for-today='exercise']")!;
    card.tabIndex = 0;
    placeRail("visible");
    await waitFor(() => expect(strip()).toBeNull());
    expect(document.activeElement).toBe(card);
  });

  it("cada acceso encogido lleva al mismo destino que su tarjeta", () => {
    render();
    const pairs = ["nutrition", "exercise"] as const;
    const expanded = pairs.map((id) => destinationOf(document.querySelector(`[data-for-today="${id}"]`)!));
    placeRail("above");
    const compact = pairs.map((id) => destinationOf(strip()!.querySelector(`[data-for-today-compact="${id}"]`)!));
    expect(compact).toEqual(expanded);
    expect(expanded).toEqual([
      { navigate: [["wellness-diet"]], search: "?tab=hoy" },
      { navigate: [["wellness-exercise"]], search: "" },
    ]);
  });
});

describe("Comunidad real en Inicio (AWA-219)", () => {
  it("sin publicación ni eventos (o sin servicio) conserva solo la entrada real, sin Próximamente", () => {
    for (const events of [null, []]) {
      cleanup();
      state.account = ACCOUNT;
      state.events = events;
      render();
      const section = within(communitySection()!);
      expect(section.queryByText("Próximos eventos de clubes")).toBeNull();
      expect(section.queryByText("Ver publicación")).toBeNull();
      expect(section.queryByText("Próximamente")).toBeNull();
      // La Comunidad ya no se repite como tarjeta "Próximamente" en el rail.
      const rail = within(screen.getByRole("list", { name: "Módulos para explorar" }));
      expect(rail.queryByRole("heading", { name: "Comunidad" })).toBeNull();
      fireEvent.click(section.getByText("Ir a Comunidad"));
      expect(state.navigate).toHaveBeenLastCalledWith("com");
      expect(takeCommunityPostHint(ACCOUNT)).toBeNull();
      expect(takeCommunityClubEventsHint(ACCOUNT)).toBeNull();
    }
  });

  it("muestra los próximos eventos con título, club y fecha/hora local, y abre los Eventos de su club", () => {
    state.account = ACCOUNT;
    state.events = EVENTS;
    render();
    const section = within(communitySection()!);
    expect(section.getByText("Próximos eventos de clubes")).toBeTruthy();
    for (const event of EVENTS) {
      expect(section.getByText(event.title)).toBeTruthy();
      expect(section.getByText(event.clubName)).toBeTruthy();
      const time = section.getByText(when(event.startsAt));
      expect(time.getAttribute("dateTime")).toBe(event.startsAt);
    }
    fireEvent.click(section.getByText("Taller de desayunos").closest("button")!);
    expect(state.navigate).toHaveBeenLastCalledWith("com");
    expect(takeCommunityClubEventsHint("otra-cuenta")).toBeNull();
  });

  it("el evento deja una pista de un solo uso para su club y la publicación la suya, sin mezclarlas", () => {
    state.account = ACCOUNT;
    state.highlight = POST;
    state.events = EVENTS;
    render();
    const section = within(communitySection()!);
    fireEvent.click(section.getByText("Caminata del sábado").closest("button")!);
    expect(takeCommunityClubEventsHint(ACCOUNT)).toBe(EVENTS[0].clubId);
    expect(takeCommunityClubEventsHint(ACCOUNT)).toBeNull();

    fireEvent.click(section.getByText("Caminata del sábado").closest("button")!);
    fireEvent.click(section.getByLabelText("Ver publicación de Equipo de bienestar en Comunidad"));
    expect(takeCommunityClubEventsHint(ACCOUNT)).toBeNull();
    expect(takeCommunityPostHint(ACCOUNT)).toBe(POST.id);
    expect(state.navigate).toHaveBeenCalledTimes(3);
  });
});
