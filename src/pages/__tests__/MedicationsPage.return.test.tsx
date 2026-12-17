import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MedicationsPage } from "../MedicationsPage";

const app = vi.hoisted(() => ({
  navigate: vi.fn(),
  showToast: vi.fn(),
  moduleReturnTo: "wellness-plan",
}));

vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../i18n/I18nContext", () => ({
  useI18n: () => ({ t: (s: string) => s, lang: "es" }),
  useT: () => (s: string) => s,
}));
vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => <button type="button">idioma</button> }));
// Sin sesión ni capacidad: la página pinta el estado "no disponible" sin red.
vi.mock("../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({
    owner: null, enabled: false, canManage: false, canSnooze: false, isLoading: false, refresh: vi.fn(),
  }),
}));

describe("MedicationsPage · retorno (KAN-135)", () => {
  // aw-ux-base: el volver al origen lo da la barra común con el historial
  // (back-stack + PatientMenu); la página ya no fija su propio destino.
  it("delega el volver en la barra común", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MedicationsPage />
      </QueryClientProvider>,
    );
    expect(screen.queryByLabelText("Volver")).toBeNull();
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("su cabecera no repite acciones de la barra común (idioma, avisos, actualizar)", () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MedicationsPage />
      </QueryClientProvider>,
    );
    const header = container.querySelector(".medications-header");
    expect(header?.textContent).toContain("Control de medicamentos");
    expect(header?.querySelectorAll("button, ion-button")).toHaveLength(0);
    expect(screen.queryByText("idioma")).toBeNull();
  });
});
