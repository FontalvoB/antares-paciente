vi.mock("../../../hooks/useMyMetricsHistory", () => ({ useMyMetricsHistory: () => ({ isLoading: false }) }));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useEffect, useImperativeHandle, useRef, type ReactElement, type ReactNode, type Ref } from "react";
import { WellnessPlan } from "../home/WellnessPlan";
import { WellnessHome } from "../home/WellnessHome";
import { AppDock } from "../../../components/shell/AppDock";

const assignments = vi.hoisted(() => vi.fn());
vi.mock("../../../utils/healthTestsApi", () => ({ fetchMyAssignments: assignments }));
vi.mock("../home/useHomeCommunityHighlight", () => ({ useHomeCommunityHighlight: () => null }));
vi.mock("../home/useHomeCommunityEvents", () => ({ useHomeCommunityEvents: () => null }));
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
import { MOTOR_DAY_REFRESH } from "../calendar/useMotorDay";
import type { PaidGeneration } from "../generation/wellness-journey-api";

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  openVoice: vi.fn(),
  openTests: vi.fn(),
  openPanic: vi.fn(),
  showToast: vi.fn(),
  goBack: vi.fn(),
  canGoBack: false,
  lang: "es" as "es" | "en",
  motorOwner: null as string | null,
  motor: { kind: "legacy" } as
    { kind: "legacy" | "unlinked" | "loading" | "error" } | { kind: "ready"; day: MotorDay },
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    flow: "app",
    user: { nombre: "Ana Torres", id: "u1" },
    navigate: state.navigate,
    openVoice: state.openVoice,
    openTests: state.openTests,
    openPanic: state.openPanic,
    showToast: state.showToast,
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
vi.mock("../calendar/motor-plan-api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  motorPlanUserId: () => state.motorOwner,
}));

// Ionic overlays need a DOM portal in the browser; emulate their open lifecycle here.
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  IonContent: ({ children, ref }: { children: ReactNode; ref?: Ref<Pick<HTMLIonContentElement, "getScrollElement">> }) => {
    const root = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => ({ getScrollElement: async () => root.current! }), []);
    return <div ref={root}>{children}</div>;
  },
  IonRefresher: () => null,
  IonItem: ({ button, onClick, children }: { button?: boolean; onClick?: () => void; children: ReactNode }) =>
    button ? <button type="button" onClick={onClick}>{children}</button> : <div>{children}</div>,
  IonLabel: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonModal: function Modal({ isOpen, children, onDidDismiss }: { isOpen: boolean; children: ReactNode; onDidDismiss?: () => void }) {
    const wasOpen = useRef(false);
    useEffect(() => {
      const dismissed = wasOpen.current && !isOpen;
      wasOpen.current = isOpen;
      if (dismissed) onDidDismiss?.();
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog">{children}</div> : null;
  },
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
let queryClient: QueryClient;
function render(component: ReactElement) {
  return renderComponent(component, { wrapper: ({ children }) =>
    <QueryClientProvider client={queryClient}>
      <MotionConfig skipAnimations>{children}</MotionConfig>
    </QueryClientProvider> });
}
const openExplore = () => {
  fireEvent.click(screen.getByText(state.lang === "en" ? "See all" : "Ver todo"));
  return within(screen.getByRole("dialog"));
};
const openInbox = () => {
  fireEvent.click(openExplore().getByText(state.lang === "en" ? "Inbox" : "Bandeja"));
  return within(screen.getByRole("dialog"));
};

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
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  window.localStorage.clear();
  vi.clearAllMocks();
  state.lang = "es";
  state.motor = { kind: "legacy" };
  state.motorOwner = null;
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Inicio tal como lo pinta PatientLayout: la página y el dock del shell (AppDock). */
function HomeWithDock() {
  return (
    <>
      <WellnessHome />
      <AppDock current="home" />
    </>
  );
}

describe("WellnessHome (KAN-142)", () => {
  it("inicia el objetivo en modo local y lleva a cuestionarios si la cuenta no tiene plan", () => {
    const view = render(<WellnessHome />);
    expect(screen.getByRole("heading", { name: "Tu plan de bienestar" })).toBeTruthy();
    fireEvent.click(screen.getByText("Definir mi objetivo"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-goal");
    state.motor = { kind: "unlinked" };
    view.rerender(<WellnessHome />);
    expect(screen.queryByText("Definir mi objetivo")).toBeNull();
    fireEvent.click(screen.getByText("Continuar cuestionarios"));
    expect(state.openTests).toHaveBeenCalledOnce();
  });

  it("muestra el plan, el progreso y los módulos sin datos clínicos retirados", () => {
    seedPlan(9);
    render(<WellnessHome />);
    expect(screen.getByRole("heading", { name: /^(Buenos días|Buenas tardes|Buenas noches), Ana$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Tu plan de hoy" })).toBeTruthy();
    expect(screen.getByText("0/5")).toBeTruthy();
    expect(screen.getByText(/· Día 10$/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Explora" })).toBeTruthy();
    openInbox();
    expect(screen.getByText("0 de 7")).toBeTruthy();
    for (const removed of ["IMC", "HbA1c", "% de grasa"]) {
      expect(screen.queryByText(new RegExp(removed))).toBeNull();
    }
  });

  it("no pasa del día 365", () => {
    seedPlan(400);
    render(<WellnessHome />);
    expect(screen.getByText(/· Día 365$/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/366/);
  });

  it("abre el Año 365 desde Progreso en Explorar", () => {
    seedPlan(0);
    render(<WellnessHome />);
    fireEvent.click(openExplore().getByText("Progreso"));
    expect(state.navigate).toHaveBeenCalledWith("wellness-year");
  });

  it("refleja el estado real de los 5 pasos", () => {
    seedPlan(0);
    saveProtocolHistory({ [localISODate(new Date())]: ALL });
    render(<WellnessHome />);
    expect(screen.getByText("5/5")).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/5 de 5 pasos.*Abrir protocolo de hoy/));
    expect(state.navigate).toHaveBeenCalledWith("protocol");
  });

  it("usa las evaluaciones de la cuenta y excluye las asignaciones retiradas", async () => {
    seedPlan(0);
    state.motorOwner = "assessment-owner";
    assignments.mockResolvedValueOnce([
      ...Array.from({ length: 9 }, () => ({ status: "completed" })),
      { status: "cancelled" },
    ]);
    render(<WellnessHome />);
    const inbox = openInbox();
    expect(await inbox.findByText("9 de 9 evaluaciones", {}, { timeout: 30000 })).toBeTruthy();
    expect(inbox.queryByText("0 de 7")).toBeNull();
    expect(inbox.queryByText("Continuar cuestionarios")).toBeNull();
  });

  it("recupera mensajes sin cerrar ni bloquear los cuestionarios", () => {
    seedPlan(0);
    const paid: PaidGeneration = {
      retry: vi.fn(), retrying: false, retryError: false,
      job: {
        generationId: "messages", submissionId: "submission", status: "failed", attempts: 1,
        exercise: { status: "ready" }, nutrition: { status: "ready" },
        inbox: { status: "failed", items: [] },
      },
    };
    const view = render(<WellnessHome paidGeneration={paid} />);
    const inbox = openInbox();
    fireEvent.click(inbox.getByText("Reintentar mensajes"));
    expect(paid.retry).toHaveBeenCalledOnce();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, retrying: true }} />);
    expect(inbox.getByText("Preparando tu bandeja")).toBeTruthy();
    expect(inbox.getByText("Continuar cuestionarios")).toBeTruthy();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, job: {
      ...paid.job, status: "ready", inbox: { status: "ready", items: [] },
    } }} />);
    expect(inbox.getByText("No tienes mensajes nuevos")).toBeTruthy();
    expect(inbox.queryByText("Reintentar mensajes")).toBeNull();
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
    render(<HomeWithDock />);
    openInbox();
    fireEvent.click(screen.getByText("Continuar cuestionarios"));
    expect(state.openTests).toHaveBeenCalled();
    // El atajo de teclado equivale a mantener pulsado.
    const orb = document.querySelector(".hm2-dock-vita")!;
    expect(orb.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(orb, { key: "Enter", shiftKey: true });
    expect(state.openVoice).not.toHaveBeenCalled();
    const panel = document.querySelector<HTMLElement>(
      '[data-vita-panel="home"]',
    )!;
    expect(panel).not.toBeNull();
    expect(document.querySelector(".hm2-dock-vita")!.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelectorAll(".vita-entry-trigger")).toHaveLength(0);
    fireEvent.click(within(panel).getByLabelText("Hablar con Vita"));
    expect(state.openVoice).toHaveBeenCalled();
  });

  it("usa el día del plan 365 cuando el Motor está listo (AWA-187)", () => {
    seedPlan(1);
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
    expect(screen.getByText(/· Día 31$/)).toBeTruthy();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    seedPlan(0);
    const view = render(<WellnessHome />);
    expect(screen.getByRole("heading", { name: /^(Good morning|Good afternoon|Good evening), Ana$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Today's plan" })).toBeTruthy();
    expect(screen.getByLabelText(/0 of 5 steps/)).toBeTruthy();
    openInbox();
    expect(screen.getByText("Wellness questionnaires")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText("Close"));
    fireEvent.click(openExplore().getByText("Program"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-plan");
    view.rerender(<WellnessPlan />);
    expect(screen.getByText("Continue my plan")).toBeTruthy();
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
    expect(screen.getByText(/· Día 1$/)).toBeTruthy();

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
    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText("Cerrar"));
    fireEvent.click(screen.getByText("Reintentar"));
    expect(getGenerationState()?.attempts).toBe(2);
    expect(screen.getByText("Estamos preparando tu plan")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.queryByRole("alert")).toBeNull();
    openInbox();
    expect(screen.getByText("Tu plan de nutrición está listo")).toBeTruthy();
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("conserva la bandeja del servicio pagado y reintenta el trabajo remoto", () => {
    seedPlan(0);
    const retry = vi.fn();
    const paid: PaidGeneration = {
      retry, retrying: false, retryError: false,
      job: { generationId: "queued-plan", submissionId: "submission", status: "failed", attempts: 1,
        exercise: { status: "ready" }, nutrition: { status: "failed" },
        inbox: { status: "ready", items: [{ id: "exercise", title: "Sesión preparada",
          body: "Tu actividad está disponible.", createdAt: new Date().toISOString() },
          { id: "welcome", title: "Tu primera jornada", body: "Los planes de demostración ya están listos.", createdAt: new Date().toISOString() }] } },
    };
    const view = render(<WellnessHome paidGeneration={paid} />);
    const messages = openInbox();
    expect(messages.getByText("Sesión preparada")).toBeTruthy();
    expect(messages.queryByText(/planes de demostración/)).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText("Cerrar"));
    fireEvent.click(screen.getByText("Reintentar"));
    expect(retry).toHaveBeenCalledOnce();
    expect(getGenerationState()).toBeNull();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, retryError: true }} />);
    expect(screen.getByText("No pudimos reintentar la generación.")).toBeTruthy();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, job: { ...paid.job, status: "ready", nutrition: { status: "ready" } } }} />);
    expect(screen.getByText("Tu plan y tu bandeja están listos")).toBeTruthy();
    expect(screen.queryByText("Reintentar")).toBeNull();
  });

  it("recarga el plan al terminar, muestra el día y retira el aviso sin recargar la app", () => {
    vi.useFakeTimers();
    state.motorOwner = "paid-owner";
    state.motor = { kind: "unlinked" };
    const refresh = vi.fn();
    window.addEventListener(MOTOR_DAY_REFRESH, refresh);
    const pending = {
      retry: vi.fn(), retrying: false, retryError: false,
      job: {
        generationId: "queued-plan", submissionId: "submission", status: "pending", attempts: 1,
        exercise: { status: "pending" }, nutrition: { status: "pending" },
        inbox: { status: "pending", items: [] },
      },
    } satisfies PaidGeneration;
    const ready: PaidGeneration = {
      ...pending, job: { ...pending.job, status: "ready",
        exercise: { status: "ready" }, nutrition: { status: "ready" }, inbox: { status: "ready", items: [] } },
    };
    try {
      const view = render(<WellnessHome paidGeneration={pending} />);
      expect(screen.queryByText("Continuar cuestionarios")).toBeNull();
      expect(refresh).not.toHaveBeenCalled();
      view.rerender(<WellnessHome paidGeneration={ready} />);
      expect(refresh).toHaveBeenCalledOnce();
      expect(screen.getByText("Consultando tu plan…")).toBeTruthy();
      state.motor = { kind: "error" };
      view.rerender(<WellnessHome paidGeneration={ready} />);
      expect(screen.getByText("Día del plan no disponible")).toBeTruthy();
      expect(screen.getByText("Reintentar")).toBeTruthy();
      expect(screen.queryByText("Consultando tu plan…")).toBeNull();
      expect(screen.queryByText("Tu plan y tu bandeja están listos")).toBeNull();
      act(() => vi.advanceTimersByTime(2500));
      expect(refresh).toHaveBeenCalledTimes(2);
      state.motor = {
        kind: "ready",
        day: { today: 1, todayLocalDate: localISODate(new Date()), status: { state: "active" },
          logStatus: "open", streak: 0, real: true },
      };
      view.rerender(<WellnessHome paidGeneration={ready} />);
      expect(screen.getByRole("heading", { name: "Tu plan de hoy" })).toBeTruthy();
      const region = screen.getByRole("region", { name: "Preparación del plan" });
      expect(within(region).getByRole("heading", { name: "Tu plan y tu bandeja están listos" })).toBeTruthy();
      expect(region.querySelector("ion-progress-bar")).toBeNull();
      act(() => vi.advanceTimersByTime(4500));
      expect(screen.queryByRole("region", { name: "Preparación del plan" })).toBeNull();
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener(MOTOR_DAY_REFRESH, refresh);
    }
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
  it("activa Brújula en el slot fijo solo al pasar la tarjeta del plan", async () => {
    const callbacks = new Map<Element, IntersectionObserverCallback>();
    vi.stubGlobal("IntersectionObserver", class {
      observe: (target: Element) => void;
      constructor(notify: IntersectionObserverCallback) {
        this.observe = (target) => { callbacks.set(target, notify); };
      }
      disconnect() {}
    });
    seedPlan(0);
    const view = render(<WellnessHome />);
    const hero = screen.getByRole("region", { name: "Tu plan de hoy" });
    await waitFor(() => expect(callbacks.has(hero)).toBe(true));
    const compass = view.container.querySelector(".hm2-compass")!;
    expect(compass.getAttribute("slot")).toBe("fixed");
    expect(compass.hasAttribute("inert")).toBe(true);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();

    const reportBottom = (bottom: number) => act(() => {
      callbacks.get(hero)!([{
        boundingClientRect: { bottom }, rootBounds: { top: 10 },
      } as IntersectionObserverEntry], {} as IntersectionObserver);
    });
    reportBottom(11);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
    reportBottom(9);
    expect(screen.getByRole("navigation", { name: "Brújula" })).toBe(compass);
    expect(compass.hasAttribute("inert")).toBe(false);
    fireEvent.click(within(compass as HTMLElement).getByLabelText("Más accesos"));
    expect(screen.getByRole("heading", { name: "Accesos de Inicio" })).toBeTruthy();
    reportBottom(11);
    expect(compass.hasAttribute("inert")).toBe(true);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
  });

  it.each(["unlinked", "loading", "error"] as const)("mantiene Brújula oculta con el plan en estado %s", (kind) => {
    state.motor = { kind };
    render(<WellnessHome />);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
    expect(screen.getByLabelText("Abrir accesos")).toBeTruthy();
  });

  it("muestra el compositor y las acciones antes del estado del plan", () => {
    state.motor = { kind: "unlinked" };
    render(<WellnessHome />);
    const composer = document.querySelector("[data-vita-home-composer]");
    const quick = screen.getByRole("region", { name: "Para ahora" });
    const plan = screen.getByRole("region", { name: "Tu plan de bienestar" });
    expect(composer?.compareDocumentPosition(quick)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(quick.compareDocumentPosition(plan)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(quick).getByLabelText("Registrar comida")).toBeTruthy();
    expect(quick.querySelectorAll(".hm2-quick [data-quick]")).toHaveLength(4);
  });

  it("deja Explora antes de Comunidad y después del plan", () => {
    state.motorOwner = "acct-order";
    state.motor = { kind: "unlinked" };
    render(<WellnessHome />);
    const plan = screen.getByRole("region", { name: "Tu plan de bienestar" });
    const explore = document.getElementById("hm2-explore-title")!;
    const community = document.getElementById("hm2-community-title")!;
    expect(plan.compareDocumentPosition(explore)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(explore.compareDocumentPosition(community)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("abre Accesos y navega con sus destinos existentes al cerrarlo", () => {
    render(<WellnessHome />);
    fireEvent.click(screen.getByLabelText("Abrir accesos"));
    const shortcuts = within(screen.getByRole("dialog"));
    expect(shortcuts.getByRole("heading", { name: "Accesos" })).toBeTruthy();
    fireEvent.click(shortcuts.getByText("Hidratación"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-diet");
    expect(window.location.search).toContain("tab=hoy");
    fireEvent.click(screen.getByLabelText("Abrir accesos"));
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Privacidad y datos"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-privacy");
  });

  it("abre Hoy te queda y separa los pasos pendientes de los ya hechos", () => {
    seedPlan(0);
    saveProtocolHistory({ [localISODate(new Date())]: ["diet"] });
    render(<WellnessHome />);
    const trigger = screen.getByLabelText("Te quedan 3: acciones de hoy");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    const bag = within(screen.getByRole("dialog"));
    expect(bag.getByRole("heading", { name: "Hoy te queda" })).toBeTruthy();
    expect(bag.getByText("3 acciones pendientes")).toBeTruthy();
    expect(bag.getByText("Hecho hoy (1)")).toBeTruthy();
    fireEvent.click(bag.getByText("Empezar por: Ejercicio"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-exercise");
  });

  it("desde Accesos, Hoy te queda sin plan no inventa tareas y deja abrir cuestionarios", () => {
    state.motor = { kind: "unlinked" };
    const { container } = render(<WellnessHome />);
    expect(container.querySelector("[data-remaining-trigger]")).toBeNull();
    fireEvent.click(screen.getByLabelText("Abrir accesos"));
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Hoy te queda"));
    const bag = within(screen.getByRole("dialog"));
    expect(bag.getByText("Tu cuenta no tiene un plan vinculado.")).toBeTruthy();
    expect(bag.queryByText(/acciones pendientes/)).toBeNull();
    fireEvent.click(bag.getByText("Continuar cuestionarios"));
    expect(state.openTests).toHaveBeenCalledOnce();
  });

  it("muestra Todo listo solo con los pendientes confirmados en cero", () => {
    seedPlan(0);
    saveProtocolHistory({ [localISODate(new Date())]: ALL });
    render(<WellnessHome />);
    const trigger = screen.getByLabelText("Todo listo: acciones de hoy");
    expect(trigger.getAttribute("data-remaining-trigger")).toBe("done");
    expect(trigger.textContent).toBe("Todo listo");
  });

  it("mientras carga el plan muestra un esqueleto en lugar del disparador", () => {
    state.motor = { kind: "loading" };
    const { container } = render(<WellnessHome />);
    const skeleton = container.querySelector("ion-skeleton-text.hm2-remaining-skeleton");
    expect(skeleton?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("[data-remaining-trigger]")).toBeNull();
  });

  it("con plan pero sin pasos confirmados no inventa un conteo", () => {
    state.motorOwner = "acct-no-steps";
    state.motor = { kind: "ready", day: {
      today: 8, todayLocalDate: localISODate(new Date()), status: { state: "active" },
      logStatus: "open", streak: 0,
    } };
    const { container } = render(<WellnessHome />);
    const trigger = container.querySelector('[data-remaining-trigger="unknown"]');
    expect(trigger?.textContent).toBe("Hoy te queda");
    expect(trigger?.hasAttribute("aria-label")).toBe(false);
    expect(trigger?.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("abre Nutrición desde Inicio y mantiene un único SOS en la barra; Comunidad es un módulo real en Explora (AWA-219)", () => {
    seedPlan(0);
    render(<HomeWithDock />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Secciones" })).getByText("Nutrición"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-diet");
    fireEvent.click(screen.getByLabelText("Abrir accesos"));
    expect(within(screen.getByRole("dialog")).queryByLabelText("Abrir SOS de emergencia")).toBeNull();
    expect(screen.getAllByLabelText("Abrir SOS de emergencia")).toHaveLength(1);
    // AWA-219: Comunidad ya no se anuncia como Próximamente en Inicio; abre la Comunidad real.
    const rail = within(screen.getByRole("list", { name: "Módulos para explorar" }));
    const community = rail.getByRole("heading", { name: "Comunidad" }).closest("article")!;
    expect(within(community as HTMLElement).queryByText("Próximamente")).toBeNull();
    fireEvent.click(within(community as HTMLElement).getByLabelText("Comunidad. Clubs y retos con otros pacientes."));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
  });

  it("muestra Podcast una vez y conserva Avisar si falla la foto", () => {
    render(<WellnessHome />);
    const hub = openExplore();
    expect(hub.getAllByText("Próximamente")).toHaveLength(1);
    expect(hub.getAllByText("Podcast")).toHaveLength(1);
    const podcast = hub.getByRole("article", { name: "Podcast" });
    const image = podcast.querySelector("img");
    expect(image).toBeTruthy();
    fireEvent.error(image!);
    expect(podcast.querySelector("img")).toBeNull();
    expect(within(podcast).getByRole("button")).toBeTruthy();
    expect(hub.getByText("Disponible")).toBeTruthy();
  });

  it("Ver todo abre Medicamentos, Comunidad y Notificaciones; la barra abre el perfil", () => {
    seedPlan(0);
    render(<HomeWithDock />);
    fireEvent.click(openExplore().getByText("Medicación"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    expect(openExplore().queryByLabelText("Comunidad, Próximamente")).toBeNull();
    fireEvent.click(openExplore().getByLabelText("Comunidad. Clubs y retos con otros pacientes."));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
    fireEvent.click(openExplore().getByText("Notificaciones"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-notifications");
    fireEvent.click(within(screen.getByRole("navigation", { name: "Secciones" })).getByText("Perfil"));
    expect(state.navigate).toHaveBeenLastCalledWith("prof");
  });
});

describe("Resumen del plan", () => {
  it("conserva los destinos de protocolo, nutrición, actividad y evaluación", () => {
    // Llegada desde Inicio: el volver común (aw-ux-base) usa el historial.
    state.canGoBack = true;
    seedPlan(9);
    render(<WellnessPlan />);
    expect(screen.getByText("Semana 2 de 53")).toBeTruthy();
    expect(screen.getByText(/10 de 365 días/)).toBeTruthy();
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
