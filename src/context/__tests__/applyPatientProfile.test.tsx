import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { AppProvider, useApp } from "../AppContext";
import { I18nProvider } from "../../i18n/I18nContext";
import type { PatientSelfProfileDto } from "../../utils/patientProfileApi";

const session = vi.hoisted(() => ({ userId: "user-a" as string | null }));

vi.mock("../../utils/sessionIdentity", () => ({ sessionUserId: () => session.userId }));
vi.mock("../../utils/threadApi", () => ({
  fetchThreadState: vi.fn().mockResolvedValue(null),
  sendChatMessage: vi.fn(),
  streamChatMessage: vi.fn(),
}));
vi.mock("../../utils/authApi", () => ({
  restoreSession: vi.fn().mockResolvedValue(null),
  getMe: vi.fn().mockResolvedValue(null),
  getAccessToken: vi.fn(() => "token"),
  isAccessTokenExpired: vi.fn(() => false),
  logoutUser: vi.fn(),
  onSessionInvalid: vi.fn(() => () => {}),
}));
vi.mock("../../utils/appointmentsApi", () => ({
  hasRealSession: () => false,
  fetchMyAppointments: vi.fn().mockResolvedValue([]),
  fetchMyRequests: vi.fn().mockResolvedValue([]),
  fetchMyContext: vi.fn().mockResolvedValue(null),
  fetchProfessionalsCatalog: vi.fn().mockResolvedValue([]),
  cancelAppointment: vi.fn(),
  createRequest: vi.fn(),
}));

const saved: PatientSelfProfileDto = {
  patientId: "p-1", firstName: "Ana", lastName: "Prueba", documentNumber: "", dateOfBirth: null,
  email: "ana@example.test", phone: "", emergencyName: "Luis", emergencyRelationship: "Hermano",
  emergencyPhone: "+573001234567", emergencyEmail: "", insurerId: null, memberId: "",
};

let apply: ReturnType<typeof useApp>["applyPatientProfile"];
function Harness() {
  const app = useApp();
  apply = app.applyPatientProfile;
  return <span data-testid="sos-phone">{app.user.fam1Cel}</span>;
}

function renderApp() {
  render(<I18nProvider><AppProvider><Harness /></AppProvider></I18nProvider>);
}

describe("AppContext · applyPatientProfile (AWA-110)", () => {
  beforeEach(() => {
    localStorage.clear();
    session.userId = "user-a";
  });

  it("pone el contacto recién guardado en el user de sesión que lee el SOS", async () => {
    renderApp();
    await waitFor(() => expect(apply).toBeTypeOf("function"));
    act(() => apply(saved, "user-a"));
    expect(screen.getByTestId("sos-phone").textContent).toBe("+573001234567");
  });

  it("ignora el perfil si la sesión ya es de otra cuenta", async () => {
    renderApp();
    await waitFor(() => expect(apply).toBeTypeOf("function"));
    const before = screen.getByTestId("sos-phone").textContent;
    session.userId = "user-b";
    act(() => apply(saved, "user-a"));
    expect(screen.getByTestId("sos-phone").textContent).toBe(before);
    expect(before).not.toBe("+573001234567");
  });
});
