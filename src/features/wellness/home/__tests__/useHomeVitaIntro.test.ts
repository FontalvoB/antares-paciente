import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useHomeVitaIntro } from "../useHomeVitaIntro";

const consent = vi.hoisted(() => ({
  recorded: vi.fn(() => true),
  verify: vi.fn<() => Promise<null>>(async () => null),
}));
vi.mock("../../../../utils/aiDisclosure", () => ({ aiDisclosureAccepted: consent.recorded }));
vi.mock("../../../../utils/legalConsents", () => ({ verifyLegalConsent: consent.verify }));

const queryPermission = vi.fn<() => Promise<{ state: PermissionState }>>();
const permissions = Object.getOwnPropertyDescriptor(navigator, "permissions");

beforeEach(() => {
  vi.clearAllMocks();
  consent.recorded.mockReturnValue(true);
  consent.verify.mockImplementation(async () => null);
  queryPermission.mockResolvedValue({ state: "granted" });
  Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: queryPermission } });
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  if (permissions) Object.defineProperty(navigator, "permissions", permissions);
  else Reflect.deleteProperty(navigator, "permissions");
});

describe("Entrada a la conversación de voz de Vita", () => {
  it("abre la sesión de voz existente una vez por pestaña si los permisos ya están concedidos", async () => {
    const openVoice = vi.fn();
    const first = renderHook(() => useHomeVitaIntro("first-visit", "es", false, openVoice));
    expect(first.result.current).toBe(true);
    await waitFor(() => expect(openVoice).toHaveBeenCalledOnce());
    expect(queryPermission).toHaveBeenCalledWith({ name: "microphone" });
    expect(consent.verify).toHaveBeenCalledWith("voice", "es", expect.any(AbortSignal));
    first.unmount();
    const second = renderHook(() => useHomeVitaIntro("first-visit", "es", false, openVoice));
    expect(second.result.current).toBe(false);
    expect(openVoice).toHaveBeenCalledTimes(1);
  });

  it("muestra la invitación si todavía no se concedió el permiso de micrófono", async () => {
    queryPermission.mockResolvedValue({ state: "prompt" });
    const openVoice = vi.fn();
    const intro = renderHook(() => useHomeVitaIntro("new-user", "es", false, openVoice));
    await act(async () => {});
    expect(intro.result.current).toBe(true);
    expect(consent.verify).not.toHaveBeenCalled();
    expect(openVoice).not.toHaveBeenCalled();
  });

  it("no intenta abrir voz si el permiso local o el consentimiento del servidor faltan", async () => {
    consent.recorded.mockReturnValue(false);
    const openVoice = vi.fn();
    renderHook(() => useHomeVitaIntro("no-disclosure", "es", false, openVoice));
    expect(queryPermission).not.toHaveBeenCalled();
    consent.recorded.mockReturnValue(true);
    consent.verify.mockRejectedValue(new Error("Falta consentimiento"));
    renderHook(() => useHomeVitaIntro("no-server-consent", "en", false, openVoice));
    await waitFor(() => expect(consent.verify).toHaveBeenCalledOnce());
    expect(openVoice).not.toHaveBeenCalled();
  });

  it("descarta la apertura pendiente cuando otro flujo toma el foco", async () => {
    let resolve!: (result: null) => void;
    consent.verify.mockImplementation(() => new Promise<null>((done) => { resolve = done; }));
    const openVoice = vi.fn();
    const intro = renderHook(({ blocked }) => useHomeVitaIntro("overlay", "en", blocked, openVoice), { initialProps: { blocked: false } });
    await waitFor(() => expect(consent.verify).toHaveBeenCalledOnce());
    intro.rerender({ blocked: true });
    await act(async () => resolve(null));
    expect(openVoice).not.toHaveBeenCalled();
  });
});
