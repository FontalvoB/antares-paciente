import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { I18nProvider } from "../../../i18n/I18nContext";
import type { MedicationWorkspace } from "../../../utils/medicationsApi";
import { SupplementsSheet } from "../supplements/SupplementsSheet";
import { validateSupplement } from "../supplements/SupplementRegisterSheet";

const record = vi.fn().mockResolvedValue({});
const toast = vi.fn();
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

vi.mock("../../../hooks/useDailyMedications", () => ({ useDailyMedications: () => ({ data: workspace, isLoading: false, isError: false, enabled: true }) }));
vi.mock("../../../hooks/useMedicationCapabilities", () => ({ useMedicationCapabilities: () => ({ owner: "u1", enabled: true, canManage: true }) }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
}));
vi.mock("../../../context/AppContext", () => ({ useApp: () => ({ showToast: toast }) }));
vi.mock("../../../utils/medicationsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/medicationsApi")>()),
  recordMyMedicationDose: (...args: unknown[]) => record(...args),
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) => (isOpen ? <div>{children}</div> : null),
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

afterEach(() => { cleanup(); record.mockClear(); });

describe("SupplementsSheet (AWA-208)", () => {
  it("lista solo suplementos de hoy con su estado y la nota de seguridad", () => {
    render(<I18nProvider><SupplementsSheet isOpen onDismiss={vi.fn()} onPanic={vi.fn()} /></I18nProvider>);
    expect(screen.getByText("Omega 3")).toBeTruthy();
    expect(screen.getByText("Creatina")).toBeTruthy();
    expect(screen.queryByText("Losartán")).toBeNull();
    expect(screen.getByText("1 toma pendiente hoy")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toMatch(/Consulta a tu profesional/);
  });

  it("Tomar registra la toma vencida con la revisión vigente", async () => {
    render(<I18nProvider><SupplementsSheet isOpen onDismiss={vi.fn()} onPanic={vi.fn()} /></I18nProvider>);
    fireEvent.click(screen.getByLabelText("Tomar Creatina"));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    const [owner, doseId, body] = record.mock.calls[0] as [string, string, { status: string; expectedRevision: number }];
    expect([owner, doseId, body.status, body.expectedRevision]).toEqual(["u1", "d2", "taken", 1]);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Toma guardada", "ok"));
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
