import { Capacitor } from "@capacitor/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../i18n/en.json";
import { SensitiveDataGate, WellnessPrivacy } from "../privacy/WellnessPrivacy";
import { exportWellnessPrivacyAudit, readWellnessConsent } from "../privacy/privacy-consent-store";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), download: vi.fn(), lang: "es", pilot: false, clearPilot: vi.fn(), token: null as string | null }));
// KAN-167: el orbe de Vita tiene sus propias pruebas (vita-entry.test.tsx).
vi.mock("../vita", () => ({ VitaEntry: () => null }));
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ user: { id: "patient" }, navigate: mocks.navigate }),
}));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: mocks.lang,
    t: (text: string, params: Record<string, string> = {}) =>
      (mocks.lang === "en" ? (en as Record<string, string>)[text] ?? text : text)
        .replace(/\{(\w+)\}/g, (_, key) => params[key] ?? ""),
  }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../privacy/wellness-export", () => ({ downloadWellnessExport: mocks.download }));
// AWA-170: la lógica del piloto tiene su propio módulo; aquí solo se comprueba la integración.
vi.mock("../analytics/pilot-analytics", () => ({
  get PILOT_ANALYTICS_AVAILABLE() { return mocks.pilot; },
  PILOT_ANALYTICS_CONSENT_VERSION: "pilot-1",
  hasPilotAnalyticsConsent: () => false,
  setPilotAnalyticsConsent: () => true,
  clearPilotAnalyticsData: mocks.clearPilot,
}));
vi.mock("../../../utils/authApi", async (original) => ({
  ...await original<typeof import("../../../utils/authApi")>(),
  getAccessToken: () => mocks.token,
}));
vi.mock("@ionic/react", () => ({
  // La marca del encabezado (ModuleHeading) pinta un IonIcon decorativo.
  IonIcon: () => <span aria-hidden="true" />,
  IonButton: ({ children, onClick, disabled }: ComponentProps<"button">) =>
    <button type="button" {...{ onClick, disabled }}>{children}</button>,
  IonCheckbox: ({ children, checked, onIonChange }: {
    children: ReactNode;
    checked: boolean;
    onIonChange: (event: { detail: { checked: boolean } }) => void;
  }) => (
    <label><input type="checkbox" checked={checked} onChange={(event) =>
      onIonChange({ detail: { checked: event.currentTarget.checked } })} />{children}</label>
  ),
  IonAlert: ({ isOpen, header, message, buttons, onDidDismiss }: {
    isOpen: boolean; header: string; message: string;
    buttons: { text: string; handler?: () => void }[]; onDidDismiss: () => void;
  }) => isOpen && (
    <div role="alertdialog" aria-label={header}>
      <p>{message}</p>
      {buttons.map(({ text, handler }) => <button key={text} onClick={() => {
        handler?.();
        onDidDismiss();
      }}>{text}</button>)}
    </div>
  ),
}));

beforeEach(() => {
  localStorage.clear();
  mocks.lang = "es";
  mocks.pilot = false;
  mocks.token = null;
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("mantiene Privacidad montada si las solicitudes llegan sin cuerpo", async () => {
  mocks.token = "e30.eyJzdWIiOiJqd3Qtb3duZXIifQ.sig";
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
  render(<WellnessPrivacy />);
  expect(await screen.findByText("No pudimos consultar tus solicitudes.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Privacidad y datos" })).toBeTruthy();
  expect(fetcher).toHaveBeenCalledOnce();
});

it("presenta los permisos por separado y acepta un consentimiento a la vez", () => {
  render(<WellnessPrivacy />);
  expect(screen.queryByText("Borrador para revisión legal")).toBeNull();
  expect(screen.getAllByText(/^Versión 1\.0/)).toHaveLength(2);
  for (const name of ["Qué recogemos", "Para qué los usamos", "Con quién los compartimos", "Consentimientos y permisos", "Tus datos en este dispositivo"]) {
    expect(screen.getByRole("heading", { name })).toBeTruthy();
  }
  const checkboxes = screen.getAllByRole<HTMLInputElement>("checkbox");
  expect(checkboxes.map(({ checked }) => checked)).toEqual([false, false]);
  fireEvent.click(checkboxes[0]);
  expect(checkboxes.map(({ checked }) => checked)).toEqual([true, false]);
  expect(screen.getByText(/^Aceptado el/).tagName).toBe("TIME");
  expect(readWellnessConsent("sensitive-data", "patient")).toBeTruthy();
});

it("ofrece contexto antes de mostrar un formulario de datos sensibles", () => {
  render(<SensitiveDataGate actor="patient" onBack={vi.fn()}><h1>Formulario</h1></SensitiveDataGate>);
  expect(screen.queryByText("Borrador para revisión legal")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Formulario" })).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.queryByRole("heading", { name: "Formulario" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  expect(screen.getByRole("heading", { name: "Formulario" })).toBeTruthy();
});

it.each(["es", "en"])("muestra la marca vigente en todos los textos de consentimiento (%s)", (lang) => {
  mocks.lang = lang;
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);

  const { container } = render(
    <>
      <SensitiveDataGate actor="patient" onBack={vi.fn()}><h1>Formulario</h1></SensitiveDataGate>
      <WellnessPrivacy />
    </>,
  );

  expect(container.textContent).not.toMatch(/COPP-ADRESD/i);
  expect(screen.getAllByText(/Vita by Antares/)).toHaveLength(5);
});

it("no bloquea el formulario en desarrollo; el muro se exige en producción", () => {
  vi.stubEnv("MODE", "development");
  render(<SensitiveDataGate actor="patient" onBack={vi.fn()}><h1>Formulario</h1></SensitiveDataGate>);
  expect(screen.getByRole("heading", { name: "Formulario" })).toBeTruthy();
  cleanup();

  vi.stubEnv("MODE", "production");
  render(<SensitiveDataGate actor="patient" onBack={vi.fn()}><h1>Formulario</h1></SensitiveDataGate>);
  expect(screen.queryByRole("heading", { name: "Formulario" })).toBeNull();
  vi.unstubAllEnvs();
});

it("exporta con el actor de la sesión", async () => {
  render(<WellnessPrivacy />);
  fireEvent.click(screen.getByRole("button", { name: "Exportar mis datos" }));
  expect(mocks.download).toHaveBeenCalledWith("patient");
  expect(await screen.findByText("Tu archivo JSON está listo.")).toBeTruthy();
});

it("conserva los datos al cancelar y borra solo al confirmar", () => {
  localStorage.setItem("wellness.plan.v1", "{}");
  localStorage.setItem("session", "active");
  render(<WellnessPrivacy />);
  const remove = screen.getByRole("button", { name: "Borrar mis datos" });
  fireEvent.click(remove);
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
  expect(localStorage.getItem("wellness.plan.v1")).toBe("{}");
  fireEvent.click(remove);
  expect(exportWellnessPrivacyAudit("patient")).toEqual([]);
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Borrar datos" }));
  expect(localStorage.getItem("wellness.plan.v1")).toBeNull();
  expect(localStorage.getItem("session")).toBe("active");
  expect(exportWellnessPrivacyAudit("patient").at(-1)?.action).toBe("deleted");
  expect(screen.getByRole("status").textContent).toContain("Tu sesión sigue abierta.");
});

it("muestra la medición del piloto y la desactiva al borrar los datos locales", () => {
  mocks.pilot = true;
  render(<WellnessPrivacy />);
  // Sin sesión no hay cuenta a la que asociar la preferencia.
  expect(screen.queryByRole("heading", { name: "Medición del piloto (opcional)" })).toBeNull();
  cleanup();
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));
  mocks.token = "e30.eyJzdWIiOiJqd3Qtb3duZXIifQ.sig";
  render(<WellnessPrivacy />);
  expect(screen.getByRole("heading", { name: "Medición del piloto (opcional)" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Borrar mis datos" }));
  expect(within(screen.getByRole("alertdialog")).getByText(/descartarán los avisos que aún no se enviaron/)).toBeTruthy();
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Borrar datos" }));
  expect(mocks.clearPilot).toHaveBeenCalledWith("jwt-owner");
});

it.each(["es", "en"])("en Android no muestra el permiso de Apple Health ni nombra Apple (%s)", (lang) => {
  mocks.lang = lang;
  mocks.pilot = true;
  mocks.token = "e30.eyJzdWIiOiJqd3Qtb3duZXIifQ.sig";
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  const { container } = render(<WellnessPrivacy />);
  expect(container.textContent).not.toMatch(/Apple/);
  // Quedan los datos sensibles, las notificaciones y la medición del piloto.
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  expect(screen.getByRole("heading", { name: lang === "en" ? "Pilot measurement (optional)" : "Medición del piloto (opcional)" })).toBeTruthy();
});

it("en iPhone conserva el permiso de Apple Health", () => {
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
  render(<WellnessPrivacy />);
  expect(screen.getByRole("heading", { name: "Apple Health" })).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "Acepto conectar Apple Health para ver mi actividad y progreso." })).toBeTruthy();
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
});
