import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "../../../i18n/I18nContext";
import type { MedicationWorkspace } from "../../../utils/medicationsApi";
import { SupplementsPage } from "../supplements/SupplementsPage";
import { SupplementRegisterPage } from "../supplements/SupplementRegisterPage";
import { validateSupplement } from "../supplements/SupplementRegisterSheet";
import { VisibleControls } from "../vita/visible";

const record = vi.fn().mockResolvedValue({});
const create = vi.fn().mockResolvedValue({});
const invalidate = vi.fn(() => Promise.resolve());
const toast = vi.fn();
const navigate = vi.fn();
const goBack = vi.fn();
const at = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const treatment = (id: string, productType: "supplement" | "medication" = "supplement") => ({
  id, medicationId: null, name: id, productType, status: "active" as const, origin: "patient_reported" as const,
  revision: 1, createdAt: at(0), dosage: 5, unit: "g", route: "oral", instructions: "Con agua",
  times: ["08:00"], timeZone: "America/Bogota", startDate: "2026-12-01", endDate: null,
});
const workspace: Partial<MedicationWorkspace> = {
  treatments: [treatment("Omega 3"), treatment("Creatina"), treatment("Losartán", "medication")],
  doses: [
    { id: "d1", treatmentId: "Omega 3", name: "Omega 3", dosage: 1, unit: "cápsula", scheduledAt: at(0), timeZone: "UTC", status: "taken", occurredAt: at(0), revision: 2 },
    { id: "d2", treatmentId: "Creatina", name: "Creatina", dosage: 5, unit: "g", scheduledAt: at(0), timeZone: "UTC", status: "pending", occurredAt: null, revision: 1 },
    { id: "d3", treatmentId: "Losartán", name: "Losartán", dosage: 50, unit: "mg", scheduledAt: at(0), timeZone: "UTC", status: "pending", occurredAt: null, revision: 1 },
  ],
  history: [],
};

let current: Partial<MedicationWorkspace> | undefined = workspace;
let status = { isLoading: false, isError: false };
vi.mock("../../../hooks/useDailyMedications", () => ({ useDailyMedications: () => ({ data: current, ...status, enabled: true }) }));
let capabilities = { owner: "u1", enabled: true, canManage: true, isLoading: false };
vi.mock("../../../hooks/useMedicationCapabilities", () => ({ useMedicationCapabilities: () => capabilities }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: invalidate }),
}));
// El avance se prueba aparte (medication-insights.test.tsx); aquí no hay servidor ni QueryClient.
const refreshInsights = vi.fn(() => Promise.resolve([]));
vi.mock("../../../hooks/useMedicationInsights", () => ({
  useSupplementInsights: () => ({ data: undefined, isLoading: false, isError: false, refetch: vi.fn() }),
  useInvalidateMedicationInsights: () => refreshInsights,
}));
vi.mock("../../../context/AppContext", () => ({ useApp: () => ({ showToast: toast, navigate, goBack }) }));
vi.mock("../../../utils/medicationsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/medicationsApi")>()),
  recordMyMedicationDose: (...args: unknown[]) => record(...args),
  createMyMedication: (...args: unknown[]) => create(...args),
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  // Campo nativo: el registro se prueba de punta a punta sin el web component.
  IonInput: ({ label, value, onIonInput }: { label?: string; value?: string; onIonInput?: (e: { detail: { value: string } }) => void }) =>
    <input aria-label={label} value={value ?? ""} onChange={(e) => onIonInput?.({ detail: { value: e.target.value } })} />,
}));

// Sin animaciones: evitan AbortError de WAAPI en happy-dom al desmontar la vista.
// El registro busca en el catálogo con useQuery (AWA-236): necesita un QueryClient.
const withShell = (page: ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}>
    <I18nProvider><MotionConfig skipAnimations>{page}</MotionConfig></I18nProvider>
  </QueryClientProvider>,
);
const renderPage = () => withShell(<SupplementsPage />);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  current = workspace;
  status = { isLoading: false, isError: false };
  capabilities = { owner: "u1", enabled: true, canManage: true, isLoading: false };
});

describe("SupplementsPage (AWA-208)", () => {
  it("es una vista completa: título h1 con foco, sin diálogo, sin Cerrar ni SOS propio", () => {
    renderPage();
    const title = screen.getByRole("heading", { level: 1, name: "Suplementos" });
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull();
    // El SOS lo pone la barra común de la vista (PatientMenu), no la página.
    expect(screen.queryByRole("button", { name: "Abrir SOS de emergencia" })).toBeNull();
  });

  it("Agregar abre la vista de registro", () => {
    renderPage();
    fireEvent.click(screen.getByLabelText("Agregar suplemento"));
    expect(navigate).toHaveBeenCalledWith("wellness-supplements-new");
  });

  it("lista solo suplementos de hoy con su estado y la nota de seguridad", () => {
    renderPage();
    expect(screen.getByText("Omega 3")).toBeTruthy();
    expect(screen.getByText("Creatina")).toBeTruthy();
    expect(screen.queryByText("Losartán")).toBeNull();
    expect(screen.getByText("1 toma pendiente hoy")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toMatch(/Consulta a tu profesional/);
  });

  it("Tomar registra la toma vencida con la revisión vigente", async () => {
    renderPage();
    fireEvent.click(screen.getByLabelText("Tomar Creatina"));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    const [owner, doseId, body] = record.mock.calls[0] as [string, string, { status: string; expectedRevision: number }];
    expect([owner, doseId, body.status, body.expectedRevision]).toEqual(["u1", "d2", "taken", 1]);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Toma guardada", "ok"));
  });

  it("muestra el avance real de hoy y agrupa por momento del día", () => {
    renderPage();
    const ring = screen.getByRole("progressbar", { name: "Tomas de hoy" });
    expect(ring.getAttribute("aria-valuetext")).toBe("1 de 2");
    // Ambas tomas son a medianoche: un solo grupo, «Noche».
    expect(screen.getByRole("heading", { name: /Noche/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Mañana/ })).toBeNull();
    expect(screen.getByText("Toca ahora: Creatina")).toBeTruthy();
    expect(screen.getByLabelText("Agregar suplemento")).toBeTruthy();
  });

  it("sin suplementos: bienvenida con un único CTA y sin anillo", () => {
    current = { ...workspace, treatments: [], doses: [] };
    renderPage();
    expect(screen.getByText("Empieza tu rutina")).toBeTruthy();
    // El CTA de la bienvenida es el único: no hay botón «Agregar» en la cabecera.
    expect(screen.getByText("Agregar mi primer suplemento")).toBeTruthy();
    expect(screen.queryByLabelText("Agregar suplemento")).toBeNull();
    expect(screen.queryByText("Agregar")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("note").textContent).toMatch(/Consulta a tu profesional/);
  });

  it("cargando y error: esqueleto ocupado o aviso con reintento, siempre con la nota", () => {
    current = undefined;
    status = { isLoading: true, isError: false };
    const view = renderPage();
    expect(screen.getByLabelText("Cargando").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("note")).toBeTruthy();
    view.unmount();
    status = { isLoading: false, isError: true };
    renderPage();
    expect(screen.getByText("No pudimos cargar tus suplementos. Inténtalo de nuevo.")).toBeTruthy();
    expect(screen.getByText("Actualizar")).toBeTruthy();
    expect(screen.queryByText("Empieza tu rutina")).toBeNull();
  });
});

describe("SupplementRegisterPage (AWA-209)", () => {
  it("vista completa con el formulario y Guardar fijo al pie", () => {
    withShell(<SupplementRegisterPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Registrar suplemento" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull();
    expect(screen.getByText("Guardar suplemento").closest(".hm2-page-footer")).toBeTruthy();
  });

  it("al guardar refresca las tomas, confirma y vuelve a Suplementos", async () => {
    withShell(<SupplementRegisterPage />);
    fireEvent.change(screen.getByLabelText("Otra hora"), { target: { value: "09:30" } });
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Creatina" } });
    fireEvent.click(screen.getByText("Guardar suplemento"));
    await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({ name: "Creatina", productType: "supplement", times: ["09:30"] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["medications", "workspace", "u1"] });
    expect(toast).toHaveBeenCalledWith("Suplemento guardado", "ok");
  });

  it("sin permiso del módulo lo explica y no muestra el formulario", () => {
    capabilities = { owner: "u1", enabled: true, canManage: false, isLoading: false };
    withShell(<SupplementRegisterPage />);
    expect(screen.getByText("No tienes acceso a este módulo.")).toBeTruthy();
    expect(screen.queryByText("Guardar suplemento")).toBeNull();
  });
});

describe("validateSupplement (AWA-209)", () => {
  it("exige nombre, dosis > 0 y hora válida", () => {
    expect(validateSupplement(" ", 5, "08:00")).toBe("Escribe el nombre del suplemento.");
    expect(validateSupplement("Creatina", 0, "08:00")).toBe("La dosis debe ser mayor que 0.");
    expect(validateSupplement("Creatina", 5, "25:00")).toBe("Elige la hora de la toma.");
    expect(validateSupplement("Creatina", 5, "17:00")).toBeNull();
  });
});

describe("Vita en la vista de registro (AWA-245)", () => {
  it("con el formulario recién abierto la dosis sigue en la primera página", () => {
    withShell(<SupplementRegisterPage />);
    const rows: Element[] = [];
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      let row = rows.indexOf(this);
      if (row < 0) row = rows.push(this) - 1;
      return new DOMRect(0, row * 4, 80, 4);
    });
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true, value: (_x: number, y: number) => rows[Math.floor(y / 4)] ?? null,
    });
    try {
      const first = new VisibleControls(() => ({ screen: "wellness-supplements-new", owner: "qa" })).observe();
      expect(first.nodes.find((node) => node.role === "spinbutton")).toMatchObject({ name: "Dosis", risk: "free" });
    } finally {
      vi.restoreAllMocks();
      Reflect.deleteProperty(document, "elementFromPoint");
    }
  });
});

describe("vitaminas en Suplementos (AWA-245)", () => {
  it("una vitamina registrada aparece con los suplementos; un medicamento no", () => {
    current = { ...workspace, treatments: [...workspace.treatments!, treatment("Vitamina D", "vitamin" as never)],
      doses: [...workspace.doses!, { id: "d4", treatmentId: "Vitamina D", name: "Vitamina D", dosage: 1000, unit: "UI",
        scheduledAt: at(0), timeZone: "UTC", status: "pending", occurredAt: null, revision: 1 }] };
    renderPage();
    expect(screen.getAllByText("Vitamina D").length).toBeGreaterThan(0);
    expect(screen.queryByText("Losartán")).toBeNull();
  });
});
