import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../i18n/en.json";
import es from "../../../i18n/es.json";
import { PilotAnalyticsConsent } from "../privacy/PilotAnalyticsConsent";

const mocks = vi.hoisted(() => ({
  lang: "es",
  token: null as string | null,
  available: true,
  consent: new Map<string, boolean>(),
  save: vi.fn<(owner: string, accepted: boolean) => boolean>(),
}));

vi.mock("../analytics/pilot-analytics", () => ({
  get PILOT_ANALYTICS_AVAILABLE() { return mocks.available; },
  PILOT_ANALYTICS_CONSENT_VERSION: "pilot-1",
  hasPilotAnalyticsConsent: (owner: string | null) => Boolean(owner && mocks.consent.get(owner)),
  setPilotAnalyticsConsent: (owner: string, accepted: boolean) => mocks.save(owner, accepted),
  clearPilotAnalyticsData: vi.fn(),
}));
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => mocks.token }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: mocks.lang,
    t: (text: string, params: Record<string, string> = {}) =>
      (mocks.lang === "en" ? (en as Record<string, string>)[text] ?? text : text)
        .replace(/\{(\w+)\}/g, (_, key) => params[key] ?? ""),
  }),
}));
vi.mock("@ionic/react", () => ({
  IonCheckbox: ({ children, checked, onIonChange, ...rest }: {
    children: ReactNode;
    checked: boolean;
    "aria-describedby"?: string;
    onIonChange: (event: { detail: { checked: boolean }; target: { checked: boolean } }) => void;
  }) => (
    <label>
      <input type="checkbox" checked={checked} aria-describedby={rest["aria-describedby"]} onChange={(event) =>
        onIonChange({ detail: { checked: event.currentTarget.checked }, target: event.currentTarget })} />
      {children}
    </label>
  ),
}));

function jwt(sub: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
  return `${encode({ alg: "none" })}.${encode({ sub })}.signature`;
}

beforeEach(() => {
  mocks.lang = "es";
  mocks.token = jwt("account-1");
  mocks.available = true;
  mocks.consent.clear();
  mocks.save.mockReset().mockImplementation((owner, accepted) => {
    mocks.consent.set(owner, accepted);
    return true;
  });
});
afterEach(cleanup);

it("está apagado por defecto y explica el aviso, el destino y la retirada", () => {
  render(<PilotAnalyticsConsent context="journey" />);
  const box = screen.getByRole<HTMLInputElement>("checkbox", { name: /avisos de uso de la app/ });
  expect(box.checked).toBe(false);
  expect(screen.getByRole("heading", { name: "Medición del piloto (opcional)" })).toBeTruthy();
  expect(screen.getByText(/servidor de Agentic Wellness IA avisos, asociados a tu cuenta/).textContent)
    .toMatch(/consultas a Vita y el uso de SOS.*lleva la hora.*nunca incluyen tus respuestas, los valores de tus mediciones, el texto de tus mensajes/);
  expect(screen.getByText(/en Privacidad y datos/).textContent).toContain("los que ya se enviaron no se borran");
  expect(screen.getByText(/^Versión pilot-1/).textContent).toContain("Desactivada");
  // La descripción accesible incluye el aviso, la retirada y la versión.
  expect(box.getAttribute("aria-describedby")?.split(" ")).toHaveLength(3);
});

it("guarda la decisión con la cuenta del JWT y permite retirarla", () => {
  render(<PilotAnalyticsConsent context="privacy" />);
  const box = screen.getByRole<HTMLInputElement>("checkbox");
  fireEvent.click(box);
  expect(mocks.save).toHaveBeenLastCalledWith("account-1", true);
  expect(box.checked).toBe(true);
  expect(screen.getByText(/^Versión pilot-1/).textContent).toContain("Activada");
  fireEvent.click(box);
  expect(mocks.save).toHaveBeenLastCalledWith("account-1", false);
  expect(box.checked).toBe(false);
  expect(screen.queryByText(/en Privacidad y datos/)).toBeNull();
});

it("avisa y conserva el estado guardado si no se pudo persistir", () => {
  mocks.save.mockReturnValue(false);
  render(<PilotAnalyticsConsent context="privacy" />);
  const box = screen.getByRole<HTMLInputElement>("checkbox");
  fireEvent.click(box);
  expect(screen.getByRole("alert").textContent).toBe("No pudimos guardar tu preferencia. Intenta de nuevo.");
  expect(box.checked).toBe(false);
});

it("no se muestra sin sesión ni fuera del build del piloto", () => {
  mocks.token = null;
  const { container, rerender } = render(<PilotAnalyticsConsent context="journey" />);
  expect(container.innerHTML).toBe("");
  mocks.token = jwt("account-1");
  mocks.available = false;
  rerender(<PilotAnalyticsConsent context="privacy" />);
  expect(container.innerHTML).toBe("");
});

it("tiene todos los textos en español e inglés", () => {
  mocks.lang = "en";
  render(<PilotAnalyticsConsent context="journey" />);
  expect(screen.getByRole("heading", { name: "Pilot measurement (optional)" })).toBeTruthy();
  expect(screen.getByText(/^Version pilot-1 · Off$/)).toBeTruthy();
  expect(screen.getByText(/notices already sent are not deleted/)).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "I agree to share app usage notices to measure the pilot." })).toBeTruthy();
  expect(screen.getByText(/never include your answers, your measurement values/)).toBeTruthy();
  for (const key of Object.keys(en).filter((key) => /piloto|Activada|Desactivada|tu preferencia/.test(key))) {
    expect((es as Record<string, string>)[key]).toBe(key);
  }
});
