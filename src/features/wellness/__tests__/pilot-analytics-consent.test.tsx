import { Capacitor } from "@capacitor/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("está apagado por defecto y explica el aviso, el destino y la retirada", () => {
  render(<PilotAnalyticsConsent context="journey" />);
  const box = screen.getByRole<HTMLInputElement>("checkbox", { name: /avisos de uso de la app/ });
  expect(box.checked).toBe(false);
  expect(screen.getByRole("heading", { name: "Medición del piloto (opcional)" })).toBeTruthy();
  expect(screen.getByText(/al servidor de Vita by Antares avisos asociados a tu cuenta/).textContent)
    .toContain("solo para medir el piloto.");
  // Qué se envía y qué nunca, en grupos con su propio subtítulo.
  const sent = screen.getByRole("heading", { name: "Enviamos avisos sobre" }).parentElement!;
  expect(within(sent).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "Cuándo empezaste y terminaste tu registro",
    "Tu plan y el protocolo diario",
    "Evaluaciones",
    "Mediciones que registras",
    "Sincronización con Apple Health",
    "Consultas a Vita y uso de SOS",
  ]);
  const detail = within(sent).getByText(/lleva la hora y, a veces, una categoría/).textContent;
  // La hora de inicio del registro se guarda antes de aceptar: el aviso dice que solo sale si aceptas.
  expect(detail).toContain("La hora en que empezaste tu registro solo se envía si aceptas antes de terminarlo.");
  const never = screen.getByRole("heading", { name: "Nunca enviamos" }).parentElement!;
  expect(never.textContent).toMatch(/Tus respuestas, los valores de tus mediciones, el texto de tus mensajes, tu ubicación, tus contactos, tu nombre, tu correo, tu teléfono ni tu dirección/);
  const withdraw = screen.getByText(/en Privacidad y datos/).textContent;
  expect(withdraw).toContain("Es opcional, no cambia tu plan y solo aplica a esta cuenta en este dispositivo.");
  expect(withdraw).toContain("los ya enviados no se borran");
  expect(screen.getByText(/^Versión pilot-1/).textContent).toContain("Desactivada");
  // La descripción accesible incluye el aviso completo (con ambos grupos), la retirada y la versión.
  const described = box.getAttribute("aria-describedby")!.split(" ");
  expect(described).toHaveLength(3);
  const notice = document.getElementById(described[0])!;
  expect(notice.contains(sent) && notice.contains(never)).toBe(true);
  expect(document.getElementById(described[1])?.textContent).toBe(withdraw);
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
  expect(screen.getByText(/^Solo aplica a esta cuenta en este dispositivo\./).textContent).toContain("los ya enviados no se borran");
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
  expect(screen.getByRole("heading", { name: "We send notices about" })).toBeTruthy();
  expect(screen.getByText("Questions to Vita and SOS use")).toBeTruthy();
  expect(screen.getByText("When you started and finished signing up")).toBeTruthy();
  expect(screen.getByText(/The time you started signing up is sent only if you accept before you finish\.$/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "We never send" })).toBeTruthy();
  expect(screen.getByText(/^Your answers, your measurement values, the text of your messages/)).toBeTruthy();
  expect(screen.getByText(/applies only to this account on this device/)).toBeTruthy();
  for (const key of Object.keys(en).filter((key) => /piloto|Activada|Desactivada|tu preferencia|tu registro/.test(key))) {
    expect((es as Record<string, string>)[key]).toBe(key);
  }
});

it.each(["es", "en"])("en Android omite la sincronización con Apple Health (%s)", (lang) => {
  mocks.lang = lang;
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  const { container } = render(<PilotAnalyticsConsent context="privacy" />);
  expect(container.textContent).not.toMatch(/Apple/);
  expect(within(container).getAllByRole("listitem")).toHaveLength(5);
});

it("en iPhone mantiene la sincronización con Apple Health", () => {
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
  render(<PilotAnalyticsConsent context="privacy" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(6);
  expect(screen.getByText("Sincronización con Apple Health")).toBeTruthy();
});
