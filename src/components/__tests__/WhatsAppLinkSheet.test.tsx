import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { ApiError } from "../../utils/apiClient";
import { WhatsAppLinkSheet } from "../WhatsAppLinkSheet";

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) => (isOpen ? <div>{children}</div> : null),
}));

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  issue: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
  chatUrl: vi.fn(),
  native: vi.fn(() => false),
  addListener: vi.fn(),
}));

vi.mock("../../utils/whatsappLinkApi", () => ({
  getWhatsAppLinkStatus: mocks.status,
  issueWhatsAppLinkCode: mocks.issue,
  whatsAppChatUrl: mocks.chatUrl,
}));
vi.mock("@capacitor/browser", () => ({ Browser: { open: mocks.open } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: mocks.native } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: mocks.addListener } }));
vi.mock("../../context/AppContext", () => ({ useApp: () => ({ showToast: mocks.toast }) }));

const show = () => render(<I18nProvider><WhatsAppLinkSheet onClose={() => {}} /></I18nProvider>);
const button = (name: string) => screen.getByText(name).closest("ion-button")!;

describe("WhatsAppLinkSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.native.mockReturnValue(false);
    mocks.addListener.mockResolvedValue({ remove: vi.fn() });
    mocks.chatUrl.mockImplementation((text?: string) =>
      "https://wa.me/18654207919" + (text ? `?text=${encodeURIComponent(text)}` : ""));
  });
  afterEach(() => vi.useRealTimers());

  it("emite un código, lo abre en WhatsApp con el texto prellenado y lo copia", async () => {
    mocks.status.mockResolvedValue({ available: true, linked: false });
    mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() + 600_000).toISOString() });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    show();

    fireEvent.click(await screen.findByText("Generar código"));
    expect(await screen.findByText("AW-7KQM-3XPD")).toBeTruthy();
    expect(screen.getByText(/Vence en (10:00|9:59) · sirve una sola vez/)).toBeTruthy();

    fireEvent.click(button("Enviar por WhatsApp"));
    expect(mocks.open).toHaveBeenCalledWith({ url: "https://wa.me/18654207919?text=AW-7KQM-3XPD" });
    fireEvent.click(button("Copiar código"));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith("AW-7KQM-3XPD"));
    expect(mocks.toast).toHaveBeenCalledWith("Código copiado", "ok");
  });

  it("al volver de WhatsApp muestra el número vinculado", async () => {
    mocks.status.mockResolvedValueOnce({ available: true, linked: false });
    mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() + 600_000).toISOString() });
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    await screen.findByText("AW-7KQM-3XPD");

    mocks.status.mockResolvedValueOnce({ available: true, linked: false });
    fireEvent.click(button("Ya lo envié"));
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(
      "Aún no vemos tu número vinculado. Envía el código e inténtalo de nuevo.", "warn"));
    expect(screen.getByText("AW-7KQM-3XPD")).toBeTruthy();

    mocks.status.mockResolvedValueOnce({ available: true, linked: true });
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(await screen.findByText("Tu WhatsApp está vinculado")).toBeTruthy();
  });

  it("el código vencido ya no se ofrece y permite pedir otro", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.status.mockResolvedValue({ available: true, linked: false });
    mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() + 2_000).toISOString() });
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    await screen.findByText("AW-7KQM-3XPD");
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(screen.getByText("Este código venció. Genera otro.")).toBeTruthy();
    expect(screen.queryByText("Enviar por WhatsApp")).toBeNull();
    expect(screen.getByText("Generar otro código")).toBeTruthy();
  });

  it("cuenta los 10 minutos desde que llega el código aunque el reloj del teléfono vaya adelantado", async () => {
    mocks.status.mockResolvedValue({ available: true, linked: false });
    // Con el teléfono 15 minutos adelantado, `expiresAt` ya parece pasado.
    mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() - 300_000).toISOString() });
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    await screen.findByText("AW-7KQM-3XPD");
    expect(screen.getByText(/Vence en (10:00|9:59) · sirve una sola vez/)).toBeTruthy();
    expect(screen.getByText("Enviar por WhatsApp")).toBeTruthy();
  });

  it("en nativo entrega wa.me al sistema y revisa el vínculo al reanudar la app", async () => {
    mocks.native.mockReturnValue(true);
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { value: { ...original, assign }, configurable: true });
    try {
      mocks.status.mockResolvedValueOnce({ available: true, linked: false });
      mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() + 600_000).toISOString() });
      show();
      fireEvent.click(await screen.findByText("Generar código"));
      await screen.findByText("AW-7KQM-3XPD");
      fireEvent.click(button("Enviar por WhatsApp"));
      await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("https://wa.me/18654207919?text=AW-7KQM-3XPD"));
      expect(mocks.open).not.toHaveBeenCalled();

      // The code is visible before its passive effect necessarily registers the listener.
      const resume = await waitFor(() => {
        const listener = mocks.addListener.mock.calls.find(([event]) => event === "resume")?.[1];
        expect(listener).toBeTypeOf("function");
        return listener as () => void;
      });
      mocks.status.mockResolvedValueOnce({ available: true, linked: true });
      act(() => { resume(); });
      expect(await screen.findByText("Tu WhatsApp está vinculado")).toBeTruthy();
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }
  });

  it("una revisión al volver a la app no descarta el código nuevo que se está emitiendo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.status.mockResolvedValue({ available: true, linked: false });
    mocks.issue.mockResolvedValueOnce({ code: "AW-AAAA-AAAA", expiresAt: new Date(Date.now() + 2_000).toISOString() });
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    await screen.findByText("AW-AAAA-AAAA");
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });

    let resolveIssue!: (value: { code: string; expiresAt: string }) => void;
    mocks.issue.mockImplementationOnce(() => new Promise((resolve) => { resolveIssue = resolve; }));
    fireEvent.click(screen.getByText("Generar otro código"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await act(async () => {
      resolveIssue({ code: "AW-BBBB-BBBB", expiresAt: new Date(Date.now() + 600_000).toISOString() });
    });
    expect(await screen.findByText("AW-BBBB-BBBB")).toBeTruthy();
  });

  it.each([
    [{ available: false, linked: false }, "WhatsApp no está disponible por ahora. Puedes seguir hablando con Vita aquí en la app."],
    [{ available: true, linked: true }, "Tu WhatsApp está vinculado"],
  ])("muestra el estado %o sin ofrecer código", async (status, text) => {
    mocks.status.mockResolvedValue(status);
    show();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText("Generar código")).toBeNull();
  });

  it.each([
    ["already_linked", "Tu WhatsApp está vinculado"],
    ["patient_inactive", "Tu perfil no está activo en el programa, así que no podemos vincular WhatsApp. Escríbenos a soporte para revisarlo."],
  ])("traduce el error %s del backend a su estado", async (code, text) => {
    mocks.status.mockResolvedValue({ available: true, linked: false });
    mocks.issue.mockRejectedValue(new ApiError({ message: code, status: 409, code }));
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it("permite reintentar si no se pudo cargar el estado", async () => {
    mocks.status.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ available: true, linked: false });
    show();
    fireEvent.click(await screen.findByText("Reintentar"));
    expect(await screen.findByText("Generar código")).toBeTruthy();
  });

  it("sin número del bot solo ofrece copiar", async () => {
    mocks.chatUrl.mockReturnValue(null);
    mocks.status.mockResolvedValue({ available: true, linked: false });
    mocks.issue.mockResolvedValue({ code: "AW-7KQM-3XPD", expiresAt: new Date(Date.now() + 600_000).toISOString() });
    show();
    fireEvent.click(await screen.findByText("Generar código"));
    await screen.findByText("AW-7KQM-3XPD");
    expect(screen.queryByText("Enviar por WhatsApp")).toBeNull();
    expect(screen.getByText("Copiar código")).toBeTruthy();
  });
});
