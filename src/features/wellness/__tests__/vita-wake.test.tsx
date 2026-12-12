import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VitaWakeHost } from "../vita/VitaWake";

const mocks = vi.hoisted(() => ({
  listen: vi.fn(), stop: vi.fn(async () => {}), openVoice: vi.fn(), minimizeVoice: vi.fn(),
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
