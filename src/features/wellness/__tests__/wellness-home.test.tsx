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
// Estos casos cubren el riel "Próximamente"; en 1.0 está apagado por build.
vi.mock("../../../utils/features", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/features")>()),
  UPCOMING_MODULES_ENABLED: true,
}));
import {
  getGenerationState,
  requestGeneration,
  setNextFailure,
} from "../generation/generation-store";
import {
  localISODate,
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
const openShortcuts = () => {
  fireEvent.click(screen.getByLabelText(state.lang === "en" ? "Open shortcuts" : "Abrir accesos"));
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
    expect(screen.getByText("Registra tu peso")).toBeTruthy();
    fireEvent.click(screen.getByText("Continuar evaluaciones"));
    expect(state.openTests).toHaveBeenCalledOnce();
  });

  it("muestra el plan, el progreso y los módulos sin datos clínicos retirados", () => {
    seedPlan(9);
    render(<WellnessHome />);
    expect(screen.getByRole("heading", { name: /^(Buenos días|Buenas tardes|Buenas noches), Ana$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Tu plan de hoy" })).toBeTruthy();
    expect(screen.getByText("Día 10 · Semana 2")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Explora" })).toBeTruthy();
    for (const removed of ["IMC", "HbA1c", "% de grasa"]) {
      expect(screen.queryByText(new RegExp(removed))).toBeNull();
    }
  });

  it("abre Conectar dispositivo, medicamentos, ejercicio y evaluaciones desde la primera fila de Explora (HOME-EXPLORA)", () => {
    seedPlan(9);
    render(<WellnessHome />);
    const grid = screen.getByRole("list", { name: "Módulos para explorar" });
    expect(within(grid).getAllByRole("listitem").slice(0, 4).map((item) => item.textContent))
      .toEqual(["Conectar dispositivo", "Control de medicamentos", "Plan de ejercicios", "Evaluación de bienestar"]);
    // Rejilla fija: nada se esconde en un rail con desplazamiento lateral.
    expect(grid.closest(".hm2-rail")).toBeNull();
    fireEvent.click(within(grid).getByText("Conectar dispositivo"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-vitals");
    fireEvent.click(within(grid).getByText("Control de medicamentos"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    fireEvent.click(within(grid).getByText("Evaluación de bienestar"));
    expect(state.openTests).toHaveBeenCalled();
  });

  it("no pasa del día 365", () => {
    seedPlan(400);
    render(<WellnessHome />);
    expect(screen.getByText("Día 365 · Semana 53")).toBeTruthy();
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
    const hero = screen.getByRole("region", { name: "Tu plan de hoy" });
    fireEvent.click(within(hero).getByText("Abrir protocolo"));
    expect(state.navigate).toHaveBeenCalledWith("protocol");
  });

  it("lleva a los cuestionarios y a Vita", () => {
    seedPlan(0);
    render(<HomeWithDock />);
    fireEvent.click(openShortcuts().getByText("Evaluaciones de bienestar"));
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
    expect(screen.getByText("Día 31 · Semana 5")).toBeTruthy();
  });

  it("se traduce al inglés", () => {
    state.lang = "en";
    seedPlan(0);
    const view = render(<WellnessHome />);
    expect(screen.getByRole("heading", { name: /^(Good morning|Good afternoon|Good evening), Ana$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Today's plan" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Today's plan" })).getByText("Open protocol")).toBeTruthy();
    expect(openShortcuts().getByText("Wellness assessments")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText("Close"));
    fireEvent.click(openExplore().getByText("Program"));
    expect(state.navigate).toHaveBeenLastCalledWith("wellness-plan");
    view.rerender(<WellnessPlan />);
    expect(screen.getByText("Continue my plan")).toBeTruthy();
  });

  it("muestra la preparación de Ejercicio y Nutrición y anuncia el plan listo", () => {
    vi.useFakeTimers();
    requestGeneration(seedPlan(0));
    render(<WellnessHome />);

    const generation = screen.getByRole("region", {
      name: "Preparación del plan",
    });
    expect(
      within(generation).getByText("Estamos preparando tu plan"),
    ).toBeTruthy();
    for (const label of ["Ejercicio", "Nutrición"]) {
      expect(
        generation.querySelector(`ion-progress-bar[aria-label="${label}"]`),
      ).toBeTruthy();
    }
    expect(generation.querySelectorAll("ion-progress-bar")).toHaveLength(2);
    expect(screen.getByText("Día 1 · Semana 1")).toBeTruthy();

    act(() => vi.advanceTimersByTime(400));
    expect(within(generation).getByText("44%")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.queryByText("Estamos preparando tu plan")).toBeNull();
    expect(screen.getByRole("heading", { name: "Tu plan está listo" })).toBeTruthy();
  });

  it("reintenta el fallo de Nutrición desde Inicio", () => {
    vi.useFakeTimers();
    setNextFailure("nutrition");
    requestGeneration(seedPlan(0));
    render(<WellnessHome />);
    act(() => vi.advanceTimersByTime(1600));

    expect(screen.getByRole("alert").textContent).toBe(
      "No pudimos preparar tu plan de nutrición",
    );
    expect(screen.getByText("Tus respuestas están guardadas")).toBeTruthy();
    fireEvent.click(screen.getByText("Reintentar"));
    expect(getGenerationState()?.attempts).toBe(2);
    expect(screen.getByText("Estamos preparando tu plan")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("heading", { name: "Tu plan está listo" })).toBeTruthy();
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("reintenta la generación remota del plan pagado", () => {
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
    fireEvent.click(screen.getByText("Reintentar"));
    expect(retry).toHaveBeenCalledOnce();
    expect(getGenerationState()).toBeNull();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, retryError: true }} />);
    expect(screen.getByText("No pudimos reintentar la generación.")).toBeTruthy();
    view.rerender(<WellnessHome paidGeneration={{ ...paid, job: { ...paid.job, status: "ready", nutrition: { status: "ready" } } }} />);
    expect(screen.getByText("Tu plan está listo")).toBeTruthy();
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
      expect(screen.queryByText("Continuar evaluaciones")).toBeNull();
      expect(refresh).not.toHaveBeenCalled();
      view.rerender(<WellnessHome paidGeneration={ready} />);
      expect(refresh).toHaveBeenCalledOnce();
      expect(screen.getByText("Consultando tu plan…")).toBeTruthy();
      state.motor = { kind: "error" };
      view.rerender(<WellnessHome paidGeneration={ready} />);
      expect(screen.getByText("Día del plan no disponible")).toBeTruthy();
      expect(screen.getByText("Reintentar")).toBeTruthy();
      expect(screen.queryByText("Consultando tu plan…")).toBeNull();
      expect(screen.queryByText("Tu plan está listo")).toBeNull();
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
      expect(within(region).getByRole("heading", { name: "Tu plan está listo" })).toBeTruthy();
      expect(region.querySelector("ion-progress-bar")).toBeNull();
      act(() => vi.advanceTimersByTime(4500));
      expect(screen.queryByRole("region", { name: "Preparación del plan" })).toBeNull();
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener(MOTOR_DAY_REFRESH, refresh);
    }
  });

  it("elimina la entrada de mensajes de Explorar", () => {
    seedPlan(0);
    render(<WellnessHome />);
    expect(openExplore().queryByText("Bandeja")).toBeNull();
  });
});

describe("Módulos del nuevo Inicio", () => {
  it("fija Brújula en el slot fijo cuando el botón del plan llega arriba", async () => {
    seedPlan(0);
    const view = render(<WellnessHome />);
    const compass = view.container.querySelector(".hm2-compass[slot=fixed]")!;
    const root = compass.parentElement!;
    const inline = screen.getByRole("region", { name: "Tu plan de hoy" }).querySelector(".hm2-compass-inline")!;
    expect(inline).toBeTruthy();
    root.getBoundingClientRect = () => ({ top: 10 } as DOMRect);
    const scrollTo = (top: number) => act(() => {
      inline.getBoundingClientRect = () => ({ top, bottom: top + 60 } as DOMRect);
      root.dispatchEvent(new Event("scroll"));
    });
    await act(async () => {});
    scrollTo(30);
    expect(compass.hasAttribute("inert")).toBe(true);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
    scrollTo(10);
    expect(screen.getByRole("navigation", { name: "Brújula" })).toBe(compass);
    expect(compass.hasAttribute("inert")).toBe(false);
    fireEvent.click(within(compass as HTMLElement).getByLabelText("Más accesos"));
    expect(screen.getByRole("heading", { name: "Accesos de Inicio" })).toBeTruthy();
    scrollTo(30);
    expect(compass.hasAttribute("inert")).toBe(true);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
  });

  it.each(["unlinked", "loading", "error"] as const)("mantiene Brújula oculta con el plan en estado %s", (kind) => {
    state.motor = { kind };
    render(<WellnessHome />);
    expect(screen.queryByRole("navigation", { name: "Brújula" })).toBeNull();
    expect(screen.getByLabelText("Abrir accesos")).toBeTruthy();
  });

  it("Para ahora solo contiene el plan; los accesos viven en Explora y el chat en el orbe", () => {
    state.motor = { kind: "unlinked" };
    render(<WellnessHome />);
    const composer = document.querySelector("[data-vita-home-composer]");
    const now = screen.getByRole("region", { name: "Para ahora" });
    const plan = screen.getByRole("region", { name: "Tu plan de bienestar" });
    const explore = screen.getByRole("region", { name: "Explora" });
    expect(composer).toBeNull();
    expect(now.contains(plan)).toBe(true);
    expect(now.querySelector("[data-quick]")).toBeNull();
    expect(now.compareDocumentPosition(explore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(explore).getByLabelText("Registrar comida")).toBeTruthy();
    expect(explore.querySelectorAll(".hm2-modules [data-quick]")).toHaveLength(4);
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
    fireEvent.click(bag.getByText("Continuar evaluaciones"));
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
    const grid = screen.getByRole("list", { name: "Módulos para explorar" });
    const community = within(grid).getByLabelText("Comunidad. Clubs y retos con otros pacientes.");
    expect(community.closest("[data-module]")?.getAttribute("data-module")).toBe("community");
    expect(screen.queryByRole("article", { name: "Comunidad" })).toBeNull();
    fireEvent.click(community);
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
    fireEvent.click(openExplore().getByText("Medicamentos"));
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
    fireEvent.click(screen.getByText("Control de medicamentos"));
    expect(state.navigate).toHaveBeenLastCalledWith("medications");
    fireEvent.click(screen.getByText("Comunidad"));
    expect(state.navigate).toHaveBeenLastCalledWith("com");
    // Sin "Reto del día": la copia de Comunidad ya no promete retos.
    expect(screen.queryByText(/Retos/)).toBeNull();
  });
});
