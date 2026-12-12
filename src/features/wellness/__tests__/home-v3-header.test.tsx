vi.mock("../../../hooks/useMyMetricsHistory", () => ({ useMyMetricsHistory: () => ({ isLoading: false }) }));
/**
 * Inicio v3 (AWA-214/221): Vita como agente de salud con IA, franja de racha,
 * puntos y campana con conteo real, y protocolo visible.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render as renderComponent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { WellnessHome } from "../home/WellnessHome";
import { localISODate } from "../state/wellness-home-store";
import type { MotorDay } from "../calendar/motor-plan-api";
import type { ProtocolRewards } from "../protocol/protocol-rewards-api";
import type { InAppNotification } from "../../../services/notifications/types";
import type { HomeCommunityHighlight } from "../../../graphql/community";
import { takeCommunityPostHint } from "../../../utils/community-home-hint";

const TODAY = localISODate(new Date());

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  openTests: vi.fn(),
  lang: "es" as "es" | "en",
  account: null as string | null,
  motor: { kind: "legacy" } as { kind: "legacy" | "unlinked" } | { kind: "ready"; day: MotorDay },
  rewards: { account: null, unavailable: false } as {
    account: string | null; unavailable: boolean; snapshot?: ProtocolRewards; refresh: () => void;
  },
  unreadCount: 0,
  notifications: [] as InAppNotification[],
  highlight: null as HomeCommunityHighlight | null,
  useNotifications: vi.fn(),
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    screen: "home",
    user: { nombre: "Ana Torres", id: "u1" },
    navigate: state.navigate,
    openVoice: vi.fn(),
    openTests: state.openTests,
    openPanic: vi.fn(),
    showToast: vi.fn(),
    canGoBack: false,
    backTarget: "home",
    goBack: vi.fn(),
  }),
}));

vi.mock("../../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../../i18n/en.json");
  const t = (key: string, params?: Record<string, string>) => {
    let text = state.lang === "en" ? ((english as Record<string, string>)[key] ?? key) : key;
    for (const [name, value] of Object.entries(params ?? {})) text = text.replaceAll(`{${name}}`, value);
    return text;
  };
  return { useT: () => t, useI18n: () => ({ t, lang: state.lang }) };
});

vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("../calendar/useMotorDay", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useMotorDay: () => state.motor,
}));
vi.mock("../calendar/motor-plan-api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  motorPlanUserId: () => state.account,
}));
vi.mock("../protocol/useProtocolRewards", () => ({ useProtocolRewards: () => state.rewards }));
vi.mock("../home/useHomeNutritionIntake", () => ({ useHomeNutritionIntake: () => null }));
vi.mock("../home/useHomeCommunityHighlight", () => ({
  useHomeCommunityHighlight: (owner: string | null) => owner ? state.highlight : null,
}));
vi.mock("../home/useHomeCommunityEvents", () => ({ useHomeCommunityEvents: () => null }));
vi.mock("../../../hooks/useNotifications", () => ({
  useNotifications: () => {
    state.useNotifications();
    return {
      notifications: state.notifications,
      unreadCount: state.unreadCount,
      isLoading: false,
      isError: false,
      error: null,
      markAsRead: vi.fn().mockResolvedValue(undefined),
      markAllAsRead: vi.fn().mockResolvedValue(undefined),
      refresh: vi.fn(),
    };
  },
}));

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  IonButton: ({ children, "aria-label": label, "aria-current": current, onClick }: React.ComponentProps<"button">) =>
    <button type="button" aria-label={label} aria-current={current} onClick={onClick}>{children}</button>,
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonRefresher: () => null,
  IonLabel: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
  IonPopover: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
}));

let queryClient: QueryClient;
function render(component: ReactNode) {
  return renderComponent(component, {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

function motorDay(streak: number): { kind: "ready"; day: MotorDay } {
  return {
    kind: "ready",
    day: { today: 31, todayLocalDate: TODAY, status: { state: "active" }, logStatus: "open", streak },
  };
}

function rewards(overrides: Partial<ProtocolRewards> = {}, steps: ProtocolRewards["today"]["steps"] = {}): typeof state.rewards {
  return {
    account: "acct-1",
    unavailable: false,
    refresh: () => undefined,
    snapshot: {
      today: { localDate: TODAY, steps, bonus: 0, closed: false },
      history: [],
      balance: 120,
      legacyBalance: 0,
      level: 2,
      levelName: "",
      streak: 0,
      longestStreak: 2,
      ...overrides,
    },
  };
}

function notification(overrides: Partial<InAppNotification> & { id: string }): InAppNotification {
  return {
    type: "promo_xyz",
    title: "Aviso",
    message: "Mensaje",
    priority: "normal",
    channel: "inapp",
    sentAt: new Date().toISOString(),
    readAt: null,
    ...overrides,
  };
}

let accountSeq = 0;
function signIn() {
  // La presentación de Vita se recuerda por cuenta: cada prueba usa una nueva.
  state.account = `acct-${++accountSeq}`;
  state.rewards = { ...rewards(), account: state.account };
}

beforeEach(() => {
  cleanup();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  window.localStorage.clear();
  vi.clearAllMocks();
  state.lang = "es";
  state.account = null;
  state.motor = { kind: "legacy" };
  state.rewards = { account: null, unavailable: false, refresh: () => undefined };
  state.unreadCount = 0;
  state.notifications = [];
  state.highlight = null;
  takeCommunityPostHint(null);
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("Vita se identifica como agente de salud con IA", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("sin plan vinculado se identifica en el hero y se presenta en español", () => {
    signIn();
    state.motor = { kind: "unlinked" };
    render(<WellnessHome />);
    expect(screen.getByRole("button", { name: "Abrir Vita, tu agente de salud con IA" })).toBeTruthy();
    expect(screen.getByText("IA")).toBeTruthy();
    expect(screen.queryByText(/^Soy Vita/)).toBeNull();
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByText("Soy Vita, tu agente de salud con IA. ¿En qué te ayudo hoy?")).toBeTruthy();
    // El saludo sigue siendo el titular de nivel 1.
    expect(screen.getByRole("heading", { level: 1, name: /^(Buenos días|Buenas tardes|Buenas noches), Ana$/ })).toBeTruthy();
  });

  it("sin plan vinculado se identifica en el hero y se presenta en inglés", () => {
    state.lang = "en";
    signIn();
    state.motor = { kind: "unlinked" };
    render(<WellnessHome />);
    expect(screen.getByRole("button", { name: "Open Vita, your AI health agent" })).toBeTruthy();
    expect(screen.getByText("AI")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByText("I'm Vita, your AI health agent. How can I help today?")).toBeTruthy();
    expect(document.body.textContent).not.toContain("AI assistant");
  });

  it.each([
    ["es", "Tu siguiente paso de hoy es tu sesión de ejercicio.", "Soy Vita"],
    ["en", "Your next step today is your exercise session.", "I'm Vita"],
  ] as const)("prioriza el siguiente paso sobre la presentación en %s", (lang, step, intro) => {
    vi.setSystemTime(new Date(TODAY + "T10:00:00"));
    state.lang = lang;
    signIn();
    state.motor = motorDay(3);
    render(<WellnessHome />);
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByText(step)).toBeTruthy();
    expect(screen.getByText(lang === "es" ? "IA" : "AI")).toBeTruthy();
    const label = lang === "es" ? "Abrir Vita, tu agente de salud con IA" : "Open Vita, your AI health agent";
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
    expect(document.body.textContent).not.toContain(intro);
  });

  it("el hero también lo dice sin sesión", () => {
    render(<WellnessHome />);
    expect(screen.getByText("IA")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir Vita, tu agente de salud con IA" })).toBeTruthy();
  });
});

describe("Franja superior: racha y puntos reales", () => {
  it("la racha es plan.streak aunque protocol-rewards diga 0 (AWA-187)", () => {
    signIn();
    state.motor = motorDay(30);
    state.rewards = { ...rewards({ streak: 0 }), account: state.account };
    render(<WellnessHome />);
    const strip = within(screen.getByRole("group", { name: "Tu progreso" }));
    const streak = within(strip.getByRole("img", { name: "Racha 30" }));
    expect(streak.getByText("Racha")).toBeTruthy();
    expect(streak.getByText("30")).toBeTruthy();
    const points = within(strip.getByRole("img", { name: "Puntos 120" }));
    expect(points.getByText("Puntos")).toBeTruthy();
    expect(points.getByText("120")).toBeTruthy();
    expect(strip.queryByRole("img", { name: "Racha 0" })).toBeNull();
    // Una sola ficha de racha en Inicio: la tarjeta del plan ya no la repite.
    expect(screen.getAllByRole("img", { name: /^Racha \d+$/ })).toHaveLength(1);
  });

  it("una racha en cero se muestra como cero, no se oculta ni se inventa", () => {
    signIn();
    state.motor = motorDay(0);
    render(<WellnessHome />);
    expect(within(screen.getByRole("group", { name: "Tu progreso" })).getByRole("img", { name: "Racha 0" })).toBeTruthy();
  });

  it("sin plan no hay racha: ni ficha ni cero inventado", () => {
    signIn();
    state.motor = { kind: "unlinked" };
    state.rewards = { account: state.account, unavailable: true, refresh: () => undefined };
    render(<WellnessHome />);
    expect(screen.queryByRole("img", { name: /^Racha \d+$/ })).toBeNull();
    expect(screen.queryByRole("img", { name: /^Puntos \d+$/ })).toBeNull();
  });

  it("los puntos salen del saldo confirmado y se ocultan si no hay confirmación", () => {
    signIn();
    state.motor = motorDay(4);
    state.rewards = { ...rewards({ balance: 1250 }), account: state.account };
    const view = render(<WellnessHome />);
    expect(screen.getByRole("img", { name: "Puntos 1.250" })).toBeTruthy();

    state.rewards = { account: state.account, unavailable: true, refresh: () => undefined };
    view.rerender(<WellnessHome />);
    expect(screen.queryByRole("img", { name: /^Puntos/ })).toBeNull();
    // La racha del plan sigue visible aunque las recompensas no respondan.
    expect(screen.getByRole("img", { name: "Racha 4" })).toBeTruthy();

    state.rewards = { ...rewards(), account: "otra-cuenta" };
    view.rerender(<WellnessHome />);
    expect(screen.queryByRole("img", { name: /^Puntos/ })).toBeNull();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    signIn();
    state.motor = motorDay(9);
    render(<WellnessHome />);
    expect(within(screen.getByRole("img", { name: "Streak 9" })).getByText("Streak")).toBeTruthy();
    expect(within(screen.getByRole("img", { name: "Points 120" })).getByText("Points")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Your progress" })).toBeTruthy();
  });

  it("abrevia los valores grandes sin perder el saldo exacto para lectores de pantalla", () => {
    signIn();
    state.motor = motorDay(9);
    state.rewards = { ...rewards({ balance: 12500 }), account: state.account };
    render(<WellnessHome />);
    expect(within(screen.getByRole("img", { name: "Puntos 12.500" })).getByText("12,5K")).toBeTruthy();
  });
});

describe("Controles de la franja superior", () => {
  it("abre la bandeja desde la franja sin un SOS en línea", () => {
    signIn();
    state.motor = motorDay(9);
    render(<WellnessHome />);
    const inbox = screen.getByLabelText("Abrir bandeja");
    const toolbar = within(inbox.closest<HTMLElement>(".hm2-toolbar")!);
    expect(toolbar.getByLabelText("Abrir accesos")).toBeTruthy();
    expect(toolbar.queryByLabelText("Abrir SOS de emergencia")).toBeNull();
    fireEvent.click(inbox);
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Bandeja" })).toBeTruthy();
  });
});

describe("Vista previa de Comunidad en Inicio", () => {
  it("solo pasa el id de la publicación auténtica a Comunidad y lo consume una vez", () => {
    signIn();
    state.highlight = {
      id: "30303030-3030-4030-8030-303030303030",
      excerpt: "Comparte tu meta de la semana.",
      authorName: "Equipo de bienestar",
      publishedAt: "2026-12-09T13:00:00Z",
      imageUrl: "https://example.invalid/featured.webp",
      pinned: true,
    };
    render(<WellnessHome />);
    expect(screen.getByText("Comparte tu meta de la semana.")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Ver publicación de Equipo de bienestar en Comunidad"));
    expect(state.navigate).toHaveBeenCalledWith("com");
    expect(takeCommunityPostHint(state.account)).toBe(state.highlight.id);
    expect(takeCommunityPostHint(state.account)).toBeNull();
  });
});

describe("Campana de notificaciones con conteo real", () => {
  it("sin sesión no hay campana ni consulta de avisos", () => {
    render(<WellnessHome />);
    expect(screen.queryByLabelText(/^Abrir notificaciones/)).toBeNull();
    expect(state.useNotifications).not.toHaveBeenCalled();
  });

  it("sin avisos sin leer la campana no muestra contador", () => {
    signIn();
    state.motor = motorDay(1);
    render(<WellnessHome />);
    const bell = screen.getByLabelText("Abrir notificaciones");
    expect(bell.querySelector(".hm2-bell-badge")).toBeNull();
  });

  it("el contador es el de avisos sin leer, no el de la bandeja, y se limita a 99+", () => {
    signIn();
    state.motor = motorDay(1);
    state.unreadCount = 3;
    const view = render(<WellnessHome />);
    const bell = screen.getByLabelText("Abrir notificaciones, 3 sin leer");
    expect(bell.querySelector(".hm2-bell-badge")?.textContent).toBe("3");
    // La bandeja de generación ya no pinta un conteo que nunca se puede leer.
    expect(screen.getByLabelText("Abrir bandeja").querySelector("ion-badge")).toBeNull();

    state.unreadCount = 150;
    view.rerender(<WellnessHome />);
    expect(screen.getByLabelText("Abrir notificaciones, 150 sin leer").querySelector(".hm2-bell-badge")?.textContent).toBe("99+");
  });

  it("abre el centro de avisos y cada aviso lleva a su destino existente", () => {
    signIn();
    state.motor = motorDay(1);
    state.unreadCount = 2;
    state.notifications = [
      notification({ id: "agua", type: "hydration_reminder", title: "Meta de hidratación de hoy" }),
      notification({ id: "tests", type: "health_test_reminder", title: "Evaluación pendiente" }),
    ];
    render(<WellnessHome />);
    expect(screen.queryByText("Meta de hidratación de hoy")).toBeNull();
    fireEvent.click(screen.getByLabelText("Abrir notificaciones, 2 sin leer"));
    const center = within(screen.getByRole("dialog"));
    expect(center.getByText("Requieren tu acción")).toBeTruthy();
    expect(center.getByText("Abrir nutrición →")).toBeTruthy();
    fireEvent.click(center.getByText("Meta de hidratación de hoy"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-diet");

    fireEvent.click(screen.getByLabelText("Abrir notificaciones, 2 sin leer"));
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Evaluación pendiente"));
    expect(state.openTests).toHaveBeenCalledOnce();
  });
});

describe("Protocolo visible en Inicio", () => {
  const stepNames = () => within(screen.getByRole("list", { name: state.lang === "en" ? "Protocol steps" : "Pasos del protocolo" }))
    .getAllByLabelText(/: /).map((step) => step.getAttribute("aria-label"));

  it("muestra los cinco pasos con su estado confirmado y el siguiente marcado", () => {
    signIn();
    state.motor = motorDay(5);
    state.rewards = { ...rewards({}, { exercise: 10, diet: 10 }), account: state.account };
    render(<WellnessHome />);
    expect(stepNames()).toEqual([
      "Ejercicio: Hecho",
      "Dieta: Hecho",
      "Vitales: Siguiente",
      "Emocional: Pendiente",
      "Cofre: Pendiente",
    ]);
    const list = screen.getByRole("list", { name: "Pasos del protocolo" });
    expect(list.querySelector('[data-state="next"] [aria-current="step"]')).toBeTruthy();
  });

  it("cada paso abre su pantalla existente; Dieta abre Nutrición en «Hoy»", () => {
    signIn();
    state.motor = motorDay(5);
    state.rewards = { ...rewards({}, { exercise: 10 }), account: state.account };
    render(<WellnessHome />);
    const open = (name: string) => fireEvent.click(screen.getByLabelText(name));
    open("Ejercicio: Hecho");
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-exercise");
    open("Vitales: Pendiente");
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-vitals");
    open("Emocional: Pendiente");
    expect(state.navigate).toHaveBeenLastCalledWith("protocol");
    open("Cofre: Pendiente");
    expect(state.navigate).toHaveBeenLastCalledWith("protocol");
    open("Dieta: Siguiente");
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-diet");
    expect(window.location.search).toContain("tab=hoy");
  });

  it("con los cinco pasos hechos no queda ninguno como siguiente", () => {
    signIn();
    state.motor = motorDay(5);
    state.rewards = { ...rewards({}, { exercise: 1, diet: 1, vitals: 1, emotional: 1, chest: 1 }), account: state.account };
    render(<WellnessHome />);
    expect(stepNames().every((name) => name?.endsWith(": Hecho"))).toBe(true);
  });

  it("no inventa un 0/5: sin pasos confirmados o con el plan en pausa no se pinta", () => {
    signIn();
    state.motor = motorDay(5);
    state.rewards = { account: state.account, unavailable: true, refresh: () => undefined };
    const view = render(<WellnessHome />);
    expect(screen.queryByRole("list", { name: "Pasos del protocolo" })).toBeNull();

    state.rewards = { ...rewards({}, { exercise: 1 }), account: state.account };
    state.motor = { kind: "ready", day: { ...motorDay(5).day, status: { state: "paused" } } };
    view.rerender(<WellnessHome />);
    expect(screen.queryByRole("list", { name: "Pasos del protocolo" })).toBeNull();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    signIn();
    state.motor = motorDay(5);
    state.rewards = { ...rewards({}, { exercise: 1 }), account: state.account };
    render(<WellnessHome />);
    expect(stepNames()).toEqual([
      "Exercise: Done",
      "Diet: Next",
      "Vitals: Pending",
      "Emotional: Pending",
      "Chest: Pending",
    ]);
  });
});
