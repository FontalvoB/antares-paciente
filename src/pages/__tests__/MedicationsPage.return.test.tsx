import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
// Sin sesión ni capacidad: la página pinta el estado "no disponible" sin red.
vi.mock("../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({
    owner: null, enabled: false, canManage: false, canSnooze: false, isLoading: false, refresh: vi.fn(),
  }),
}));

describe("MedicationsPage · retorno (KAN-135)", () => {
  it("el botón Volver regresa a la pantalla de origen", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MedicationsPage />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByLabelText("Volver"));
    expect(app.navigate).toHaveBeenCalledWith("wellness-plan");
  });
});
