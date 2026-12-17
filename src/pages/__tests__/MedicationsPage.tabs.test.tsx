import type { ComponentProps, ReactNode, Ref } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MedicationTreatment, MedicationWorkspace } from "../../utils/medicationsApi";
import type { MedicationSupply } from "../../utils/medicationMonitoringApi";

/* AWA-240: cinco pestañas pasan a tres sin perder funciones.
   Inventario vive en Mi lista e Historial en Reportes. */

vi.mock("../../context/AppContext", () => ({ useApp: () => ({ navigate: vi.fn(), showToast: vi.fn() }) }));
vi.mock("../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    params ? key.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? "") : key;
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children, ref }: { children: ReactNode; ref?: Ref<HTMLDivElement> }) => <div ref={ref}>{children}</div>,
}));
vi.mock("../../hooks/useMotionPrefs", () => ({ useMotionPrefs: () => ({ reducedMotion: true }) }));
vi.mock("../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({
    owner: "u1", enabled: true, canManage: true, canSnooze: true, isLoading: false, refresh: vi.fn(),
  }),
}));
vi.mock("../../hooks/useDailyMedications", () => ({ useMedicationLiveRefresh: () => undefined }));
vi.mock("../../features/live-activity/useSessionActivity", () => ({
  useSessionActivity: () => undefined, hasSessionActivity: () => false,
}));
vi.mock("../../utils/authApi", () => ({ getAccessToken: () => "token" }));
vi.mock("../../utils/sessionIdentity", () => ({ sessionUserId: () => "u1" }));
const api = vi.hoisted(() => ({ workspace: null as unknown, inventory: [] as unknown[] }));
vi.mock("../../utils/medicationsApi", async importOriginal => ({
  ...(await importOriginal<typeof import("../../utils/medicationsApi")>()),
  fetchMyMedications: async () => api.workspace,
}));
vi.mock("../../utils/medicationMonitoringApi", async importOriginal => ({
  ...(await importOriginal<typeof import("../../utils/medicationMonitoringApi")>()),
  fetchMyInventory: async () => ({ items: api.inventory, page: 1, pageSize: 20, total: api.inventory.length }),
}));
vi.mock("../../components/medications/PrnSection", () => ({ PrnSection: () => null }));
vi.mock("../../components/medications/MedicationForm", () => ({ MedicationForm: () => null }));
vi.mock("../../components/medications/MedicationReminderSettings", () => ({ MedicationReminderSettings: () => null }));
vi.mock("../../components/nutrition/FoodPhotoStage", () => ({ FoodPhotoStage: () => null }));
vi.mock("../../components/medications/PatientMedicationInventory", () => ({
  PatientMedicationInventory: ({ headingRef, onEditingChange }: {
    headingRef?: Ref<HTMLHeadingElement>; onEditingChange?: (editing: boolean) => void;
  }) => <section aria-label="Mi inventario">
    <h2 ref={headingRef} tabIndex={-1}>Mi inventario</h2>
    <button type="button" onClick={() => onEditingChange?.(true)}>Registrar existencias</button>
  </section>,
}));
vi.mock("../../components/medications/PatientMedicationEffects", () => ({
  PatientMedicationEffects: ({ onEditingChange }: { onEditingChange?: (editing: boolean) => void }) =>
    <section aria-label="Síntomas reportados">
      <button type="button" onClick={() => onEditingChange?.(true)}>Reportar síntoma</button>
      <button type="button" onClick={() => onEditingChange?.(false)}>Cancelar reporte</button>
    </section>,
}));
vi.mock("../../components/medications/PatientMedicationHistory", () => ({
  PatientMedicationHistory: () => <section aria-label="Adherencia semanal" />,
}));
vi.mock("@ionic/react", () => {
  const Button = ({ children, onClick, disabled, "aria-label": label }: ComponentProps<"button">) =>
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label}>{children}</button>;
  return {
    IonActionSheet: () => null, IonAlert: () => null, IonModal: () => null, IonContent: () => null,
    IonSpinner: () => null, IonIcon: () => null, IonSkeletonText: () => <span />,
    IonBadge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
    IonButton: Button,
    IonSegment: ({ children, value, onIonChange, "aria-label": label }: {
      children: ReactNode; value: string; "aria-label"?: string;
      onIonChange: (event: { detail: { value: string } }) => void;
    }) => <div role="tablist" aria-label={label} data-value={value} onClick={event => {
      const tab = (event.target as HTMLElement).closest("[data-segment]")?.getAttribute("data-segment");
      if (tab) onIonChange({ detail: { value: tab } });
    }}>{children}</div>,
    IonSegmentButton: ({ children, value }: { children: ReactNode; value: string }) =>
      <button type="button" role="tab" data-segment={value}>{children}</button>,
  };
});

const { MedicationsPage } = await import("../MedicationsPage");

const treatment = (patch: Partial<MedicationTreatment>): MedicationTreatment => ({
  id: "t1", medicationId: null, name: "Metformina", productType: "medication", status: "active",
  origin: "staff_recorded", revision: 1, createdAt: "2026-12-01T00:00:00Z", isRequired: true,
  dosage: 850, unit: "mg", route: "oral", instructions: "", times: ["08:00"], timeZone: "America/Bogota",
  startDate: "2026-12-01", endDate: null, ...patch,
});
const supply: MedicationSupply = {
  id: "s1", patientId: "u1", patientName: "Paciente", treatmentId: "t1", name: "Metformina", unit: "tabletas",
  balance: 4, dailyUsage: 1, daysRemaining: 4, expiresOn: null, revision: 1, tracked: true,
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MedicationsPage />
    </QueryClientProvider>,
  );
}
const tabs = () => screen.getByRole("tablist", { name: "Secciones de medicamentos" });
const openTab = (name: string) => fireEvent.click(within(tabs()).getByRole("tab", { name }));

beforeEach(() => {
  api.workspace = {
    patient: { id: "u1", name: "Paciente", mrn: "1" }, access: { enabled: true, revision: 1 },
    treatments: [treatment({})], doses: [], history: [], adherence: null,
    summary: { activeTreatments: 1, scheduledDoses: 0, takenDoses: 0, pendingDoses: 0 },
  } satisfies MedicationWorkspace;
  api.inventory = [supply];
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => cleanup());

describe("MedicationsPage · tres pestañas (AWA-240)", () => {
  it("muestra Hoy, Mi lista y Reportes en la cabecera fija, en ese orden", async () => {
    const { container } = renderPage();
    await screen.findByRole("tablist", { name: "Secciones de medicamentos" });
    expect(within(tabs()).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["Hoy", "Mi lista", "Reportes"]);
    expect(container.querySelector(".medications-header")?.contains(tabs())).toBe(true);
    expect(tabs().dataset.value).toBe("today");
  });

  it("Mi lista reúne los medicamentos y el inventario", async () => {
    renderPage();
    await screen.findByRole("tablist");
    openTab("Mi lista");
    expect(screen.getByRole("heading", { name: "Mis medicamentos" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Metformina" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Mi inventario" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Añadir medicamento" })).toBeTruthy();
  });

  it("el formulario de existencias ocupa Mi lista solo", async () => {
    renderPage();
    await screen.findByRole("tablist");
    openTab("Mi lista");
    fireEvent.click(screen.getByRole("button", { name: "Registrar existencias" }));
    expect(screen.queryByRole("heading", { name: "Mis medicamentos" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Añadir medicamento" })).toBeNull();
  });

  it("Reportes reúne los síntomas y el historial, con un solo CTA", async () => {
    renderPage();
    await screen.findByRole("tablist");
    openTab("Reportes");
    expect(screen.getByRole("region", { name: "Síntomas reportados" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Historial" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Adherencia semanal" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Añadir medicamento" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reportar síntoma" }));
    expect(screen.queryByRole("heading", { name: "Historial" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar reporte" }));
    expect(screen.getByRole("heading", { name: "Historial" })).toBeTruthy();
  });

  it("«Ver inventario» en Hoy lleva a Mi lista y baja a su inventario", async () => {
    renderPage();
    const link = await screen.findByRole("button", { name: "Ver inventario" });
    await act(async () => { fireEvent.click(link); });
    expect(tabs().dataset.value).toBe("list");
    const heading = screen.getByRole("heading", { name: "Mi inventario" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(heading.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "auto" });
  });
});
