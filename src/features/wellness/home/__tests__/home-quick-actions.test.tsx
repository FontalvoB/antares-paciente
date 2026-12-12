import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import supplementsArt from "../../../../assets/quick-access/quick-supplements.webp";
import mealArt from "../../../../assets/quick-access/quick-meal.webp";
import symptomsArt from "../../../../assets/quick-access/quick-symptoms.webp";
import emergencyArt from "../../../../assets/quick-access/quick-emergency.webp";
import weightArt from "../../../../assets/quick-access/quick-weight.webp";
import type { MotorDayView } from "../home-today";
import { takeCloseDayFocus } from "../../checkin/close-day-focus";
import { WellnessHome } from "../WellnessHome";

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  user: { id: "test-user", nombre: "Paciente demo", fam1Nombre: "", fam1Cel: "" },
  goal: null as string | null,
  motor: { kind: "unlinked" } as MotorDayView,
  canManage: false,
  medications: {
    enabled: true, capabilityLoading: false, data: { treatments: [], doses: [], history: [] },
  },
  history: { heightCm: 174, metrics: [{ code: "weight", points: [{ date: "2026-12-11", value: 83 }] }] },
}));

vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({ screen: "home", user: state.user, navigate: state.navigate }),
}));
vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("../../calendar/useMotorDay", async (original) => ({
  ...(await original<object>()), useMotorDay: () => state.motor,
}));
vi.mock("../../calendar/motor-plan-api", async (original) => ({
  ...(await original<object>()), motorPlanUserId: () => "test-account",
}));
vi.mock("../home-plan-goal", () => ({ verifiedPlanGoal: () => state.goal }));
vi.mock("../useHomeCommunityHighlight", () => ({ useHomeCommunityHighlight: () => null }));
vi.mock("../useHomeCommunityEvents", () => ({ useHomeCommunityEvents: () => null }));
vi.mock("../../../../hooks/useDailyMedications", () => ({ useDailyMedications: () => state.medications }));
vi.mock("../../../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({ owner: "test-account", canManage: state.canManage }),
}));
vi.mock("../../../../hooks/useMyMetricsHistory", () => ({ useMyMetricsHistory: () => ({ history: state.history }) }));
vi.mock("../../protocol/useProtocolRewards", () => ({ useProtocolRewards: () => ({ account: null, unavailable: false, refresh: vi.fn() }) }));
vi.mock("../../../../hooks/useNotifications", () => ({ useNotifications: () => ({ notifications: [], unreadCount: 0 }) }));
vi.mock("../HomeVitaCloud", () => ({ HomeVitaCloud: () => null }));
vi.mock("../../vita", () => ({ VitaEntry: () => null, useVitaPanel: () => ({ expanded: false }) }));
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonRefresher: () => null,
  IonChip: ({ children, role, onKeyDown, onClick }: ComponentProps<"button">) =>
    <button type="button" {...{ role, onKeyDown, onClick }}>{children}</button>,
  IonInput: ({ label, value }: { label?: string; value?: string }) =>
    <input aria-label={label} value={value ?? ""} readOnly />,
  IonTextarea: () => null,
  IonSelect: () => null,
  IonSelectOption: () => null,
  IonButton: ({ children, className, disabled, onClick, "aria-label": label, "aria-busy": busy, "data-quick": quickId }:
    ComponentProps<"button"> & { "data-quick"?: string }) =>
    <button type="button" {...{ className, disabled, onClick }} data-quick={quickId} aria-label={label} aria-busy={busy}>{children}</button>,
  IonModal: ({ children, isOpen, onDidDismiss, "aria-labelledby": labelledBy }: {
    children: ReactNode; isOpen: boolean; onDidDismiss?: () => void; "aria-labelledby"?: string;
  }) => {
    const wasOpen = useRef(false);
    useEffect(() => {
      const dismissed = wasOpen.current && !isOpen;
      wasOpen.current = isOpen;
      if (dismissed) onDidDismiss?.();
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog" aria-labelledby={labelledBy}>{children}</div> : null;
  },
}));

let queryClient: QueryClient;
const mount = () => render(<QueryClientProvider client={queryClient}><WellnessHome /></QueryClientProvider>);
const quick = () => screen.getByRole("region", { name: "Para ahora" });

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  state.navigate.mockClear();
  state.user.fam1Nombre = "";
  state.user.fam1Cel = "";
  state.goal = null;
  state.motor = { kind: "unlinked" };
  state.canManage = false;
  state.medications.enabled = true;
  state.medications.capabilityLoading = false;
  takeCloseDayFocus();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  window.history.replaceState(null, "", "/");
});

describe("Para ahora", () => {
  it("muestra solo cuatro accesos, sin duplicados, con contacto vacío e IMC real", () => {
    const { container } = mount();
    const shortcuts = [...quick().querySelectorAll("[data-quick]")];
    expect(shortcuts.map((el) => el.getAttribute("data-quick")))
      .toEqual(["supplements", "symptoms", "emergency", "weight"]);
    const arts = shortcuts.map((shortcut) => shortcut.querySelector('img.hm2-quick-art[aria-hidden="true"][alt=""]'));
    expect(arts.map((art) => art?.getAttribute("src"))).toEqual([supplementsArt, symptomsArt, emergencyArt, weightArt]);
    for (const art of arts) expect(art?.nextElementSibling?.className).toBe("hm2-quick-label");
    expect(shortcuts[1].querySelector(".hm2-quick-meta")).toBeNull();
    // Etiquetas cortas de una palabra; el nombre accesible conserva la acción completa.
    expect(shortcuts.map((el) => el.querySelector(".hm2-quick-label")?.textContent))
      .toEqual(["Suplementos", "Síntomas", "Emergencia", "Peso"]);
    expect(shortcuts[2].querySelector('.hm2-quick-meta[data-tone="attention"]')?.textContent).toBe("Sin registrar");
    expect(within(quick()).getByRole("button", { name: "Contacto de emergencia. Sin registrar" })).toBe(shortcuts[2]);
    expect(within(quick()).getByText("IMC 27,4")).toBeTruthy();
    expect(container.querySelector(".hm2-carousel")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Atajos directos" })).toBeNull();
  });

  it("el objetivo verificado cambia el nombre, pero abre suplementos", () => {
    state.goal = "Bajar de peso";
    mount();
    expect(within(quick()).getByText("Producto")).toBeTruthy();
    const action = within(quick()).getByLabelText("Registrar tu producto de control de peso. Sin tomas hoy");
    expect(action.querySelector(".hm2-quick-art")?.getAttribute("src")).toBe(supplementsArt);
    expect(action.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(action);
    expect(state.navigate).toHaveBeenCalledWith("wellness-supplements");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sin módulo ofrece Registrar comida en Nutrición Hoy, con cuatro acciones", () => {
    state.medications.enabled = false;
    mount();
    expect(quick().querySelectorAll("[data-quick]")).toHaveLength(4);
    const action = within(quick()).getByLabelText("Registrar comida");
    expect(action.querySelector(".hm2-quick-art")?.getAttribute("src")).toBe(mealArt);
    expect(action.querySelector(".hm2-quick-label")?.textContent).toBe("Comida");
    fireEvent.click(action);
    expect(state.navigate).toHaveBeenCalledWith("wellness-diet");
    expect(location.search).toBe("?tab=hoy");
  });

  it("sin permisos de medicamentos envía al cierre con el hint de síntomas", () => {
    mount();
    fireEvent.click(within(quick()).getByLabelText("Registrar síntomas"));
    expect(state.navigate).toHaveBeenCalledWith("wellness-checkin");
    expect(takeCloseDayFocus()).toBe("symptoms");
    expect(takeCloseDayFocus()).toBeNull();
  });

  it("con permiso abre la vista de síntomas, sin hoja", () => {
    state.canManage = true;
    mount();
    const action = within(quick()).getByLabelText("Registrar síntomas");
    expect(action.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(action);
    expect(state.navigate).toHaveBeenCalledWith("wellness-symptoms");
    expect(takeCloseDayFocus()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("usa solo el nombre de pila y abre la vista de contacto", () => {
    state.user.fam1Nombre = "Contacto Demo";
    state.user.fam1Cel = "+12025550102";
    mount();
    expect(within(quick()).getByText("Contacto")).toBeTruthy();
    const action = within(quick()).getByLabelText("Contacto de emergencia. Contacto");
    expect(action.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(action);
    expect(state.navigate).toHaveBeenCalledWith("wellness-emergency");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("muestra el contacto como pendiente cuando falta el teléfono", () => {
    state.user.fam1Nombre = "Contacto Demo";
    mount();
    expect(within(quick()).getByLabelText("Contacto de emergencia. Sin registrar")).toBeTruthy();
  });

  it("abre la vista de peso; el traspaso al cierre vive en la vista", () => {
    state.motor = { kind: "ready", day: {
      today: 11, todayLocalDate: "2026-12-11", personId: "test-person", status: { state: "active" },
      logStatus: "open", streak: 0,
    } };
    mount();
    const action = within(quick()).getByLabelText("Registrar peso. IMC 27,4");
    expect(action.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(action);
    expect(state.navigate).toHaveBeenCalledWith("wellness-weight");
    expect(takeCloseDayFocus()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("distingue la carga de la disponibilidad sin inventar el conteo", () => {
    state.medications.capabilityLoading = true;
    mount();
    const action = within(quick()).getByLabelText("Registrar suplementos");
    expect(action.hasAttribute("disabled")).toBe(true);
    expect(action.getAttribute("aria-busy")).toBe("true");
    expect(action.querySelector("ion-skeleton-text.hm2-quick-meta-skeleton")).not.toBeNull();
    expect(action.textContent).not.toContain("Sin tomas hoy");
  });
});
