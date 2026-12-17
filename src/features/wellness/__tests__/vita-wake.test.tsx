import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VitaWakeHost, VitaWakeProfileSetting } from "../vita/VitaWake";

const mocks = vi.hoisted(() => ({
  listen: vi.fn(), stop: vi.fn(async () => {}), openVoice: vi.fn(), minimizeVoice: vi.fn(),
  authorize: vi.fn(async () => {}), showToast: vi.fn(),
  addListener: undefined as undefined | ((event: string, callback: () => void) => Promise<{ remove: () => void }>),
  voiceOpen: false, panicOpen: false, sosActive: false,
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => "ios" }, registerPlugin: () => mocks,
}));
vi.mock("../../../context/AppContext", () => ({ useApp: () => mocks }));
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => "a.eyJzdWIiOiJhIn0.z" }));
vi.mock("../../../i18n/I18nContext", () => ({ useI18n: () => ({ lang: "es", t: (key: string) => key }) }));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
  mocks.panicOpen = false;
  mocks.addListener = undefined;
});
it("abre una sola conversación con la barra activa al detectar la frase", async () => {
  localStorage.setItem("vita.wake.a", "1");
  mocks.listen.mockResolvedValueOnce({ result: "detected" });
  render(<VitaWakeHost />);
  await waitFor(() => expect(mocks.openVoice).toHaveBeenCalledTimes(1));
  expect(mocks.minimizeVoice).toHaveBeenCalledTimes(1);
});
it("descarta una detección pendiente cuando se abre SOS", async () => {
  localStorage.setItem("vita.wake.a", "1");
  let detect!: (value: { result: string }) => void;
  mocks.listen.mockImplementationOnce(() => new Promise(resolve => { detect = resolve; }));
  const view = render(<VitaWakeHost />);
  mocks.panicOpen = true;
  view.rerender(<VitaWakeHost />);
  await act(async () => detect({ result: "detected" }));
  expect(mocks.openVoice).not.toHaveBeenCalled();
  expect(mocks.stop).toHaveBeenCalled();
});

it("conserva la preferencia tras un fallo temporal y cancela el reintento al desmontar", async () => {
  localStorage.setItem("vita.wake.a", "1");
  mocks.listen.mockResolvedValueOnce({ result: "unavailable" });
  const view = render(<VitaWakeHost />);
  await act(async () => {});
  expect(mocks.listen).toHaveBeenCalledWith({ locale: "es-CO" });
  expect(localStorage.getItem("vita.wake.a")).toBe("1");
  view.unmount();
  expect(mocks.stop).toHaveBeenCalled();
});

it("en Perfil viene apagado y no pide permisos hasta que la persona lo enciende", async () => {
  render(<VitaWakeProfileSetting />);
  const toggle = screen.getByRole("switch", { name: "Activar con «Hey Vita»" });
  expect((toggle as HTMLInputElement).checked).toBe(false);
  expect(screen.getByText(/Solo con la app abierta/)).toBeTruthy();
  expect(mocks.authorize).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(toggle); });
  expect(mocks.authorize).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem("vita.wake.a")).toBe("1");
  expect((toggle as HTMLInputElement).checked).toBe(true);
  expect(screen.getByText("Mientras escucha, Vita muestra un micrófono. Solo con la app abierta.")).toBeTruthy();
});

it("si se niega el permiso, el interruptor sigue apagado y explica dónde permitirlo", async () => {
  mocks.authorize.mockRejectedValueOnce(new Error("microphone-permission"));
  render(<VitaWakeProfileSetting />);
  const toggle = screen.getByRole("switch", { name: "Activar con «Hey Vita»" });
  await act(async () => { fireEvent.click(toggle); });
  expect((toggle as HTMLInputElement).checked).toBe(false);
  expect(localStorage.getItem("vita.wake.a")).toBeNull();
  expect(mocks.showToast).toHaveBeenCalledWith("Permite el micrófono y el reconocimiento de voz en Ajustes.", "warn");
});

it("anuncia la escucha una vez y la mantiene al renovar el reconocedor", async () => {
  localStorage.setItem("vita.wake.a", "1");
  let ready!: () => void;
  mocks.addListener = async (_event, callback) => { ready = callback; return { remove: () => {} }; };
  let renew!: (value: { result: string }) => void;
  mocks.listen.mockImplementationOnce(() => new Promise(resolve => { renew = resolve; }))
    .mockImplementation(() => new Promise(() => {}));
  render(<VitaWakeHost />);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("");
  await waitFor(() => expect(ready).toBeTypeOf("function"));
  act(() => ready());
  expect(status.textContent).toBe("Vita te escucha. Di «Hey Vita» para hablar.");
  await act(async () => renew({ result: "renew" }));
  expect(status.textContent).toBe("Vita te escucha. Di «Hey Vita» para hablar.");
  mocks.panicOpen = true;
  cleanup();
});
