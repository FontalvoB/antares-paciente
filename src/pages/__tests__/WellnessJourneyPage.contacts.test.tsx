import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { WellnessJourneyPage } from "../WellnessJourneyPage";
import { ApiError } from "../../utils/apiClient";
import type { WizardExtraSection } from "../../features/wellness/components/objective/ObjectiveWizard";
import type { PatientEmergencyContact } from "../../utils/patientProfileApi";

const mocks = vi.hoisted(() => ({
  latest: vi.fn(),
  submit: vi.fn(),
  retry: vi.fn(),
  profile: vi.fn(),
  saveContacts: vi.fn(),
  form: vi.fn(),
  applyProfile: vi.fn(),
}));

vi.mock("../../features/wellness/generation/wellness-journey-api", () => ({
  latestJourneyGeneration: mocks.latest,
  submitJourneyGoal: mocks.submit,
  retryJourneyGeneration: mocks.retry,
}));
vi.mock("../../utils/patientProfileApi", () => ({
  fetchMyPatientProfile: mocks.profile,
  updateMyEmergencyContacts: mocks.saveContacts,
}));
// El cuestionario tiene sus propias pruebas: aquí solo importa qué sección recibe y qué pasa al generar.
vi.mock("../../features/wellness/components/objective", () => ({
  ObjectiveWizard: ({ extraSection, onGenerate }: { extraSection?: WizardExtraSection; onGenerate: () => void }) => (
    <div>
      {extraSection ? (
        <section aria-label={extraSection.title}>
          {extraSection.content}
          <output>{extraSection.error ?? "ok"}</output>
        </section>
      ) : <p>sin contactos</p>}
      <button type="button" onClick={onGenerate}>generar</button>
    </div>
  ),
}));
vi.mock("../../components/EmergencyContactsForm", () => ({
  EmergencyContactsForm: (props: {
    primary: PatientEmergencyContact; secondary: PatientEmergencyContact;
    onPrimaryChange: (value: PatientEmergencyContact) => void;
  }) => {
    mocks.form(props);
    return (
      <button type="button" onClick={() => props.onPrimaryChange({
        name: "  Luis Pérez ", relationship: "Hermano", phone: "+573001234567", email: "",
      })}>completar</button>
    );
  },
}));
vi.mock("../../components/PatientLayout", () => ({
  PatientLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../features/wellness/components/PaidJourneyMasthead", () => ({
  PaidJourneyMasthead: () => null,
}));
vi.mock("../../context/AppContext", () => ({
  useApp: () => ({
    user: { nombre: "Ana", email: "ana@example.com" },
    logout: vi.fn(),
    applyPatientProfile: mocks.applyProfile,
  }),
}));
vi.mock("../../i18n/I18nContext", () => {
  const t = (key: string) => key;
  return { useT: () => t, useI18n: () => ({ t, lang: "es" }) };
});
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" disabled={disabled} onClick={onClick}>{children}</button>
  ),
  IonSpinner: () => null,
}));

const backup = { name: "Marta", relationship: "Madre", phone: "+573009876543", email: "" };
const profile = (patch: Record<string, unknown> = {}) => ({
  patientId: "p-1", firstName: "Ana", lastName: "Prueba", documentNumber: "", dateOfBirth: null,
  email: "ana@example.com", phone: "", emergencyName: "", emergencyRelationship: "",
  emergencyPhone: "", emergencyEmail: "", insurerId: "insurer-1", memberId: "", ...patch,
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WellnessJourneyPage userId="user-1">{() => <p>plan</p>}</WellnessJourneyPage>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.latest.mockRejectedValue(new ApiError({ message: "x", status: 404, code: "no_generation" }));
  mocks.submit.mockResolvedValue({ submissionId: "s", generationId: "g", status: "pending", attempts: 1 });
});

describe("WellnessJourneyPage · contactos de emergencia (AWA-110)", () => {
  it("pide el principal en el cuestionario, conserva el respaldo guardado y lo guarda antes del plan", async () => {
    mocks.profile.mockResolvedValue(profile({ secondaryEmergencyContact: backup }));
    mocks.saveContacts.mockImplementation(async (primary: PatientEmergencyContact) =>
      profile({ emergencyName: primary.name, emergencyPhone: primary.phone, secondaryEmergencyContact: backup }));
    renderPage();
    const section = await screen.findByRole("region", { name: "Contactos de emergencia" });
    await waitFor(() => expect(section.querySelector("output")?.textContent)
      .toBe("El contacto principal requiere nombre y teléfono."));
    expect(mocks.form).toHaveBeenLastCalledWith(expect.objectContaining({ secondary: backup }));

    fireEvent.click(screen.getByRole("button", { name: "completar" }));
    expect(section.querySelector("output")?.textContent).toBe("ok");
    fireEvent.click(screen.getByRole("button", { name: "generar" }));

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(mocks.saveContacts).toHaveBeenCalledWith(
      { name: "Luis Pérez", relationship: "Hermano", phone: "+573001234567", email: "" },
      backup,
      expect.objectContaining({ expectedUserId: "user-1", signal: expect.any(AbortSignal) }),
    );
    expect(mocks.saveContacts.mock.invocationCallOrder[0]).toBeLessThan(mocks.submit.mock.invocationCallOrder[0]);
    // El SOS lee el user de sesión: el contacto guardado llega antes de entrar a Inicio.
    expect(mocks.applyProfile).toHaveBeenCalledWith(
      expect.objectContaining({ emergencyName: "Luis Pérez", emergencyPhone: "+573001234567" }),
      "user-1",
    );
    expect(mocks.applyProfile.mock.invocationCallOrder[0]).toBeLessThan(mocks.submit.mock.invocationCallOrder[0]);
  });

  it("lee el perfil ligado a la cuenta del cuestionario", async () => {
    mocks.profile.mockResolvedValue(profile());
    renderPage();
    await screen.findByRole("button", { name: "completar" });
    expect(mocks.profile).toHaveBeenCalledWith(expect.any(AbortSignal), "user-1");
  });

  it("al cerrar el cuestionario cancela el guardado y no lo aplica a otra sesión", async () => {
    mocks.profile.mockResolvedValue(profile());
    let resolveSave: (value: unknown) => void = () => {};
    let signal: AbortSignal | undefined;
    mocks.saveContacts.mockImplementation((_p: unknown, _s: unknown, options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise((resolve) => { resolveSave = resolve; });
    });
    const view = renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "completar" }));
    fireEvent.click(screen.getByRole("button", { name: "generar" }));
    await waitFor(() => expect(mocks.saveContacts).toHaveBeenCalledTimes(1));
    view.unmount();
    expect(signal?.aborted).toBe(true);
    resolveSave(profile({ emergencyName: "Luis", emergencyPhone: "+573001234567" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.applyProfile).not.toHaveBeenCalled();
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it("no vuelve a pedir ni sobrescribe un contacto principal ya guardado", async () => {
    mocks.profile.mockResolvedValue(profile({ emergencyName: "Luis", emergencyPhone: "+573001234567" }));
    renderPage();
    expect(await screen.findByText("sin contactos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "generar" }));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(mocks.saveContacts).not.toHaveBeenCalled();
  });

  it("si no se guardan los contactos no envía el cuestionario y lo explica", async () => {
    mocks.profile.mockResolvedValue(profile());
    mocks.saveContacts.mockRejectedValue(new ApiError({ message: "x", status: 400 }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "completar" }));
    fireEvent.click(screen.getByRole("button", { name: "generar" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos guardar tus contactos de emergencia. Revisa los datos e intenta de nuevo.",
    );
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it("sin el perfil bloquea la sección y ofrece reintentar sin asumir que no hay contactos", async () => {
    // La consulta reintenta una vez por sí sola antes de mostrar el fallo.
    mocks.profile.mockRejectedValue(new ApiError({ message: "x", status: 503 }));
    renderPage();
    expect((await screen.findByRole("alert", {}, { timeout: 4_000 })).textContent)
      .toBe("No pudimos cargar tus contactos de emergencia. Intenta de nuevo.");
    const section = screen.getByRole("region", { name: "Contactos de emergencia" });
    expect(section.querySelector("output")?.textContent)
      .toBe("No pudimos cargar tus contactos de emergencia. Intenta de nuevo.");
    expect(screen.queryByRole("button", { name: "completar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "generar" }));
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBe(2));
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(mocks.saveContacts).not.toHaveBeenCalled();
    mocks.profile.mockResolvedValue(profile({ emergencyName: "Luis", emergencyPhone: "+573001234567" }));
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("sin contactos")).toBeTruthy();
  });

  it("un usuario con plan entra a Inicio sin consultar contactos", async () => {
    mocks.latest.mockResolvedValue({ submissionId: "s", generationId: "g", status: "ready", attempts: 1 });
    renderPage();
    expect(await screen.findByText("plan")).toBeTruthy();
    expect(mocks.profile).not.toHaveBeenCalled();
  });
});
