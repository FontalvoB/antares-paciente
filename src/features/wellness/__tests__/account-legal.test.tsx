import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { AccountLegalPrompt, isMembershipLegalGate, useAccountLegalAccess } from "../privacy/AccountLegalGate";

const state = vi.hoisted(() => ({ apiFetch: vi.fn(), logout: vi.fn(), account: "account-a" }));

vi.mock("../../../utils/apiClient", () => ({ apiFetch: state.apiFetch, ApiError: Error }));
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => "fixture-token" }));
vi.mock("../../../utils/sessionIdentity", () => ({ sessionUserId: () => state.account }));
vi.mock("../../../utils/legalConsents", () => ({ createConsentRequestKey: () => "test-request" }));
vi.mock("../../../context/AppContext", () => ({ useApp: () => ({ logout: state.logout }) }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({ lang: "en", t: (value: string) => value }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, disabled, onClick, "aria-describedby": describedBy }: {
    children: ReactNode; disabled?: boolean; onClick: () => void; "aria-describedby"?: string;
  }) => <button disabled={disabled} aria-describedby={describedBy} onClick={onClick}>{children}</button>,
  IonCheckbox: ({ children, checked, disabled, onIonChange }: {
    children: ReactNode; checked: boolean; disabled?: boolean;
    onIonChange: (event: { detail: { checked: boolean } }) => void;
  }) => <label><input type="checkbox" checked={checked} disabled={disabled}
    onChange={event => onIonChange({ detail: { checked: event.target.checked } })} />{children}</label>,
  IonIcon: () => null,
  IonSpinner: () => <span />,
}));

function status(accepted: boolean, versionId = "current-terms") {
  return {
    locale: "es", enforcementEnabled: true, acceptanceRequired: !accepted,
    documents: [{
      scope: "account-terms", receiptId: accepted ? "receipt" : null,
      document: { title: "Términos publicados", versionId, version: "2.0", locale: "es", content: "Texto exacto" },
    }],
  };
}

function privacyOf(base: ReturnType<typeof status>) {
  return { ...base.documents[0], scope: "account-privacy", document: {
    ...base.documents[0].document, versionId: "current-privacy", title: "Privacidad publicada", content: "Texto privado",
  } };
}

function Application({ active, membership = false }: { active: boolean; membership?: boolean }) {
  const access = useAccountLegalAccess(active, membership);
  return access.canEnter ? <p>Inicio de prueba</p> : <AccountLegalPrompt access={access} />;
}

describe("documentos legales de cuenta", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_ENFORCE_ACCOUNT_LEGAL_CONSENTS", "true");
    state.account = "account-a";
    state.apiFetch.mockReset();
    state.logout.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("pide únicamente la versión pendiente y vuelve a Inicio en la misma cuenta", async () => {
    state.apiFetch.mockResolvedValueOnce(status(false))
      .mockResolvedValueOnce({ id: "receipt" }).mockResolvedValueOnce(status(true));
    const queryClient = new QueryClient();
    render(<QueryClientProvider client={queryClient}><Application active /></QueryClientProvider>);
    expect(screen.queryByText("Inicio de prueba")).toBeNull();
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    expect(await screen.findByText("Inicio de prueba")).toBeTruthy();
    expect(state.apiFetch).toHaveBeenNthCalledWith(2, "/api/v1/me/account-legal-consents/acceptances",
      expect.objectContaining({
        expectedUserId: "account-a",
        body: { versionId: "current-terms", locale: "es", idempotencyKey: "test-request" },
      }));
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("cambia de cuenta sin reutilizar la autorización anterior y ofrece reintento ante fallo", async () => {
    state.apiFetch.mockResolvedValueOnce(status(true)).mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValueOnce(status(false, "terms-b"));
    const queryClient = new QueryClient();
    const app = () => <QueryClientProvider client={queryClient}><Application active /></QueryClientProvider>;
    const view = render(app());
    expect(await screen.findByText("Inicio de prueba")).toBeTruthy();
    state.account = "account-b";
    view.rerender(app());
    expect(screen.queryByText("Inicio de prueba")).toBeNull();
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
    await waitFor(() => expect(state.apiFetch).toHaveBeenLastCalledWith("/api/v1/me/account-legal-consents?locale=en",
      expect.objectContaining({ expectedUserId: "account-b" })));
  });

  it("comprueba la sesión al restaurar y vuelve a pedir la versión si cambia mientras se lee", async () => {
    const changed = Object.assign(new Error("Version changed"), { code: "ACCOUNT_LEGAL_VERSION_CHANGED" });
    const next = status(false, "new-terms");
    state.apiFetch.mockResolvedValueOnce(status(false)).mockRejectedValueOnce(changed)
      .mockResolvedValueOnce({ ...next, documents: [...next.documents, privacyOf(next)] })
      .mockResolvedValueOnce({ id: "terms-receipt" }).mockResolvedValueOnce({ id: "privacy-receipt" })
      .mockResolvedValueOnce(status(true));
    const queryClient = new QueryClient();
    const app = (active: boolean) => <QueryClientProvider client={queryClient}><Application active={active} /></QueryClientProvider>;
    const view = render(app(false));
    expect(state.apiFetch).not.toHaveBeenCalled();
    view.rerender(app(true));
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Documentos de la cuenta" }));

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    await waitFor(() => expect(state.apiFetch).toHaveBeenCalledTimes(3));
    // AWA-110: la versión nueva y la política llegan juntas, en una sola pantalla y sin marcar.
    expect(await screen.findByText("Texto privado")).toBeTruthy();
    const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map(box => box.checked)).toEqual([false, false]);
    fireEvent.click(boxes[0]);
    expect((screen.getByRole("button", { name: "Aceptar y continuar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(boxes[1]);
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    expect(await screen.findByText("Inicio de prueba")).toBeTruthy();
    expect(state.apiFetch).toHaveBeenNthCalledWith(4, expect.stringContaining("/acceptances"),
      expect.objectContaining({ body: expect.objectContaining({ versionId: "new-terms" }) }));
    expect(state.apiFetch).toHaveBeenNthCalledWith(5, expect.stringContaining("/acceptances"),
      expect.objectContaining({ body: expect.objectContaining({ versionId: "current-privacy" }) }));
  });

  it("acepta Términos y Privacidad en una pantalla con un recibo por documento y no repite el ya guardado", async () => {
    const both = status(false);
    state.apiFetch.mockResolvedValueOnce({ ...both, documents: [...both.documents, privacyOf(both)] })
      .mockResolvedValueOnce({ id: "terms-receipt" }).mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValueOnce({ id: "privacy-receipt" }).mockResolvedValueOnce(status(true));
    render(<QueryClientProvider client={new QueryClient()}><Application active /></QueryClientProvider>);
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
    expect(screen.getByText("Texto privado")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Términos publicados" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Privacidad publicada" })).toBeTruthy();
    for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    expect(await screen.findByText("Inicio de prueba")).toBeTruthy();
    const acceptances = state.apiFetch.mock.calls.filter(([url]) => String(url).endsWith("/acceptances"))
      .map(([, options]) => (options as { body: { versionId: string } }).body.versionId);
    expect(acceptances).toEqual(["current-terms", "current-privacy", "current-privacy"]);
  });

  it("muestra el texto largo completo por bloques, con versión y una pista hasta marcar cada casilla", async () => {
    const both = status(false);
    const content = "1. Objeto\n\nPrimer párrafo del documento.\nSegunda línea del mismo párrafo.\n\n\nDATOS PERSONALES\n\nÚltimo párrafo.";
    state.apiFetch.mockResolvedValueOnce({ ...both, documents: [
      { ...both.documents[0], document: { ...both.documents[0].document, content } }, privacyOf(both),
    ] });
    render(<QueryClientProvider client={new QueryClient()}><Application active /></QueryClientProvider>);
    expect(await screen.findByRole("heading", { level: 3, name: "1. Objeto" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "DATOS PERSONALES" })).toBeTruthy();
    const paragraph = screen.getByText(/Primer párrafo del documento\./);
    expect(paragraph.tagName).toBe("P");
    expect(paragraph.textContent).toBe("Primer párrafo del documento.\nSegunda línea del mismo párrafo.");
    expect(screen.getByText("Último párrafo.").tagName).toBe("P");
    // Un documento de un solo bloque no se convierte en encabezado.
    expect(screen.getByText("Texto privado").tagName).toBe("P");
    expect(screen.getAllByText("Versión {version}")).toHaveLength(2);
    const cta = screen.getByRole("button", { name: "Aceptar y continuar" }) as HTMLButtonElement;
    expect(cta.disabled).toBe(true);
    expect(cta.getAttribute("aria-describedby")).toBe("account-legal-hint");
    expect(screen.getByText("Marca la casilla de cada documento para continuar.")).toBeTruthy();
    for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
    expect(cta.disabled).toBe(false);
    expect(screen.queryByText("Marca la casilla de cada documento para continuar.")).toBeNull();
    expect(state.apiFetch).toHaveBeenCalledTimes(1);
  });
});

describe("documentos legales de una membresía pagada", () => {
  const unavailable = Object.assign(new Error("Unavailable"), { code: "ACCOUNT_LEGAL_DOCUMENT_UNAVAILABLE", status: 503 });
  const app = (queryClient: QueryClient, membership: boolean) =>
    <QueryClientProvider client={queryClient}><Application active membership={membership} /></QueryClientProvider>;

  beforeEach(() => {
    vi.stubEnv("VITE_ENFORCE_ACCOUNT_LEGAL_CONSENTS", "false");
    state.account = "account-a";
    state.apiFetch.mockReset();
    state.logout.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sin membresía y con el flag apagado, la cuenta entra sin consultar documentos", () => {
    render(app(new QueryClient(), false));
    expect(screen.getByText("Inicio de prueba")).toBeTruthy();
    expect(state.apiFetch).not.toHaveBeenCalled();
  });

  it("exige los documentos publicados aunque el flag esté apagado y luego entra", async () => {
    state.apiFetch.mockResolvedValueOnce(status(false)).mockResolvedValueOnce({ id: "receipt" })
      .mockResolvedValueOnce(status(true));
    render(app(new QueryClient(), true));
    expect(screen.queryByText("Inicio de prueba")).toBeNull();
    expect(screen.getByRole("heading", { name: "Tu membresía está activa" })).toBeTruthy();
    expect(document.querySelector(".auth-burbuja-brand")).toBeNull();
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
    expect(screen.getByText(/revisa y acepta los Términos y la Política de privacidad/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
    expect(await screen.findByText("Inicio de prueba")).toBeTruthy();
  });

  it("sin documentos publicados muestra la membresía vinculada, reintento y cierre de sesión", async () => {
    state.apiFetch.mockRejectedValueOnce(unavailable).mockResolvedValueOnce(status(false));
    render(app(new QueryClient(), true));
    expect(await screen.findByText("Tu cuenta ya está vinculada a tu membresía.")).toBeTruthy();
    expect(screen.queryByText(/revisa y acepta/)).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText("Inicio de prueba")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(state.logout).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Texto exacto")).toBeTruthy();
  });

  it("no entra con un estado sin documentos aunque no exija aceptación", async () => {
    state.apiFetch.mockResolvedValueOnce({ locale: "es", enforcementEnabled: false, acceptanceRequired: false, documents: [] });
    render(app(new QueryClient(), true));
    expect(await screen.findByText("Tu cuenta ya está vinculada a tu membresía.")).toBeTruthy();
    expect(screen.queryByText("Inicio de prueba")).toBeNull();
  });

  it("un fallo de red no se presenta como documentos pendientes de publicar", async () => {
    state.apiFetch.mockRejectedValueOnce(new Error("Sin conexión"));
    render(app(new QueryClient(), true));
    expect((await screen.findByRole("alert")).textContent)
      .toBe("No pudimos comprobar los documentos de tu cuenta. Intenta de nuevo.");
    expect(screen.queryByText("Tu cuenta ya está vinculada a tu membresía.")).toBeNull();
  });
});

describe("confirmación de membresía sin SOS flotante", () => {
  it("solo la membresía pendiente (carga, error o documentos) oculta el SOS global", () => {
    expect(isMembershipLegalGate({ membership: true, canEnter: false })).toBe(true);
    expect(isMembershipLegalGate({ membership: true, canEnter: true })).toBe(false);
    expect(isMembershipLegalGate({ membership: false, canEnter: false })).toBe(false);
    expect(isMembershipLegalGate({ membership: false, canEnter: true })).toBe(false);
  });

  it("App condiciona solo el acceso rápido al gate de membresía y conserva el resto del SOS", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    expect(app).toMatch(/showingMembershipGate =\s*welcome\.launchReady && !showingLinkFlow && isMembershipLegalGate\(legalAccess\)/);
    expect(app).toContain("<SosAccessEnabled.Provider value={!showingMembershipGate && !awaitingPaidQuestionnaire}>");
    expect(app).toMatch(/<SosLayer>[\s\S]*<PanicOverlay \/>[\s\S]*<\/SosLayer>/);
  });
});
