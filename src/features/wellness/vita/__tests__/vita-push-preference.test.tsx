import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { VitaPushPreference } from "../VitaPushPreference";

const mock = vi.hoisted(() => ({
  checkPermissions: vi.fn(), requestPermissions: vi.fn(), saveWellnessConsent: vi.fn(),
  registerForPush: vi.fn(), changeVitaPush: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/push-notifications", () => ({ PushNotifications: mock }));
vi.mock("../../../../utils/pushNotifications", () => mock);
vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ user: {}, navigate: vi.fn() }) }));
vi.mock("../../../../i18n/I18nContext", () => ({ useI18n: () => ({ lang: "es", t: (key: string) => key }) }));
vi.mock("../../privacy/privacy-consent-store", () => ({
  ...mock, wellnessPrivacyActor: () => "patient", readWellnessConsent: () => false,
}));
vi.mock("../../../../services/chat/vita-proactive", () => ({
  ...mock, readVitaPreferences: async () => ({ enabled: false, channels: {}, currentConsentVersion: "vita-proactive-v1" }),
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <button onClick={onClick}>{children}</button>,
  IonSkeletonText: () => null,
  IonAlert: ({ isOpen, buttons }: { isOpen: boolean; buttons: { handler: () => void }[] }) =>
    isOpen && <button onClick={buttons[1].handler}>Permitir</button>,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each(["prompt", "granted", "denied"])("explica el permiso antes de tratar el estado %s", async receive => {
  mock.checkPermissions.mockResolvedValue({ receive });
  mock.requestPermissions.mockResolvedValue({ receive: "granted" });
  mock.changeVitaPush.mockResolvedValue({ enabled: true, channels: { push: true } });
  render(<VitaPushPreference />);
  fireEvent.click(await screen.findByText("Activar avisos de Vita"));
  expect(mock.checkPermissions).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Permitir"));
  if (receive === "denied") {
    await screen.findByRole("alert");
    expect(mock.changeVitaPush).not.toHaveBeenCalled();
    expect(mock.saveWellnessConsent).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(mock.changeVitaPush).toHaveBeenCalledTimes(1));
    expect(mock.registerForPush).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Desactivar avisos de Vita")).toBeTruthy();
  }
  expect(mock.requestPermissions).toHaveBeenCalledTimes(receive === "prompt" ? 1 : 0);
});
