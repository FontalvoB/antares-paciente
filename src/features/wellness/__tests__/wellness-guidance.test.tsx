import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n/I18nContext";
import { WellnessGuidance } from "../WellnessGuidance";

vi.mock("../calendar/motor-plan-api", () => ({ motorPlanUserId: () => "account-1" }));
vi.mock("../../../utils/apiClient", () => ({
  apiFetch: () => Promise.resolve({ state: "unavailable" }),
}));

const GENERAL =
  "Plan general de alimentación, solo informativo. Antes de cambiar tu alimentación, consulta a un profesional de la salud.";
const PENDING = "Aviso de bienestar pendiente de revisión.";

afterEach(cleanup);

describe("WellnessGuidance", () => {
  it("sin revisión aprobada muestra la línea de pendiente (por defecto)", async () => {
    render(<I18nProvider><WellnessGuidance kind="diet" /></I18nProvider>);
    await waitFor(() => expect(screen.getByRole("note").textContent).toBe(PENDING));
  });

  it("en Nutrición (N13) muestra el aviso general con ícono, sin la línea suelta", async () => {
    render(
      <I18nProvider><WellnessGuidance kind="diet" icon pendingAsGeneral /></I18nProvider>,
    );
    const note = screen.getByRole("note");
    await waitFor(() => expect(note.textContent).toBe(GENERAL));
    expect(note.querySelector("ion-icon")).not.toBeNull();
    expect(screen.queryByText(PENDING)).toBeNull();
  });
});
