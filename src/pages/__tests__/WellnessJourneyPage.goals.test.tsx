import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { WellnessJourneyPage } from "../WellnessJourneyPage";
import { ApiError } from "../../utils/apiClient";

const mocks = vi.hoisted(() => ({
  latest: vi.fn(),
  submit: vi.fn(),
  retry: vi.fn(),
  lang: "en" as "en" | "es",
}));

vi.mock("../../features/wellness/generation/wellness-journey-api", () => ({
  latestJourneyGeneration: mocks.latest,
  submitJourneyGoal: mocks.submit,
  retryJourneyGeneration: mocks.retry,
}));
vi.mock("../../components/PatientLayout", () => ({
  PatientLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../features/wellness/components/PaidJourneyMasthead", () => ({
  PaidJourneyMasthead: ({ subtitle, variant }: { subtitle: string; variant?: string }) => (
    <header data-testid="paid-masthead" data-variant={variant}>{subtitle}</header>
  ),
}));
vi.mock("../../context/AppContext", () => ({
  useApp: () => ({ user: { nombre: "Ana", email: "ana@example.com" }, logout: vi.fn() }),
}));
vi.mock("../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../i18n/en.json");
  const { default: spanish } = await import("../../i18n/es.json");
  const translate = (key: string, params?: Record<string, string>) => {
    const dictionary = (mocks.lang === "en" ? english : spanish) as Record<string, string>;
    let text = dictionary[key] ?? key;
    for (const [name, value] of Object.entries(params ?? {})) {
      text = text.replaceAll(`{${name}}`, value);
    }
    return text;
  };
  return {
    useT: () => translate,
    useI18n: () => ({ t: translate, lang: mocks.lang }),
  };
});
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, disabled, type }: {
    children: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit";
  }) => (
    <button type={type ?? "button"} disabled={disabled} onClick={onClick}>{children}</button>
  ),
  IonInput: ({ label, value }: { label?: string; value?: string }) => (
    <label>{label}<input aria-label={label} value={value ?? ""} readOnly /></label>
  ),
  IonCheckbox: ({ children }: { children?: ReactNode }) => <label>{children}</label>,
  IonBadge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonProgressBar: () => null,
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WellnessJourneyPage userId="user-1">{() => <p>plan</p>}</WellnessJourneyPage>
    </QueryClientProvider>,
  );
}

const goalButtons = async () => {
  const legend = await screen.findByText(
    mocks.lang === "en" ? "Choose a goal for your plan." : "Elige una meta para tu plan.",
  );
  return within(legend.closest("fieldset") as HTMLElement).getAllByRole("button");
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  Object.values(mocks).forEach((mock) => typeof mock === "function" && mock.mockReset());
  mocks.latest.mockRejectedValue(
    new ApiError({ message: "x", status: 404, code: "no_generation" }),
  );
});

describe("WellnessJourneyPage · Tu objetivo (pago)", () => {
  it("ofrece todas las metas existentes, no solo bajar de peso", async () => {
    mocks.lang = "es";
    renderPage();
    const buttons = await goalButtons();
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Bajar de peso",
      "Subir masa muscular",
      "Definir",
    ]);
  });

  it("muestra las metas traducidas y permite elegir otra distinta de bajar", async () => {
    mocks.lang = "en";
    renderPage();
    const buttons = await goalButtons();
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Lose weight",
      "Build muscle",
      "Improve muscle definition",
    ]);
    expect(buttons.every((button) => button.getAttribute("aria-pressed") === "false")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Build muscle" }));
    expect(screen.getByRole("button", { name: "Build muscle", pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Improve muscle definition" }));
    expect(screen.getByRole("button", { name: "Improve muscle definition", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Build muscle", pressed: false })).toBeTruthy();
  });

  it("usa la cabecera del cuestionario con la etiqueta de prueba, un solo h1 y el primer paso", async () => {
    mocks.lang = "es";
    renderPage();
    await goalButtons();
    const masthead = screen.getByTestId("paid-masthead");
    expect(masthead.getAttribute("data-variant")).toBe("questionnaire");
    expect(masthead.textContent).toBe("Flujo de prueba");
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Tu objetivo"]);
    // Una pregunta por pantalla: el total depende de los contactos que falten.
    expect(screen.getByText(/^Paso 1 de \d+$/)).toBeTruthy();
  });
});
