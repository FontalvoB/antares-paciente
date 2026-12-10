import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InAppNotification } from "../../../services/notifications/types";
import { NotificationBannerHost } from "../NotificationBannerHost";

const testState = vi.hoisted(() => ({
  notifications: [] as InAppNotification[],
  hasFreshResult: true,
  serverUpdatedAt: 1,
  refresh: vi.fn(),
  markAsRead: vi.fn(async () => {}),
  useNotifications: vi.fn(),
  app: { navigate: vi.fn(), openTests: vi.fn(), panicOpen: false, voiceOpen: false },
}));

vi.mock("../../../hooks/useNotifications", () => ({
  useNotifications: (live: boolean) => {
    testState.useNotifications(live);
    return testState;
  },
}));
vi.mock("../../../context/AppContext", () => ({ useApp: () => testState.app }));
vi.mock("../../../i18n/I18nContext", () => ({
  useT: () => (text: string, params = {}) =>
    text.replace("{n}", String((params as { n?: string }).n ?? "")),
}));
vi.mock("../NotificationsModal", () => ({
  NotificationsModal: () => <div role="dialog" aria-label="Notificaciones" />,
}));
vi.mock("@ionic/react", () => ({
  IonToast: ({ isOpen, message, buttons, onDidDismiss }: {
    isOpen: boolean;
    message: string;
    buttons: { text?: string; handler?: () => void; htmlAttributes?: { "aria-label": string } }[];
    onDidDismiss: () => void;
  }) => isOpen && (
    <aside role="status">
      {message}
      {buttons.map((button) => {
        const label = button.text ?? button.htmlAttributes?.["aria-label"];
        return <button key={label} onClick={() => { button.handler?.(); onDidDismiss(); }}>{label}</button>;
      })}
    </aside>
  ),
}));

const notification = (id: string, seconds: number, type = "hydration_reminder"): InAppNotification => ({
  id, type, title: id, sentAt: new Date(Date.UTC(2026, 11, 10, 12, 0, seconds)).toISOString(),
  channel: "inapp", readAt: null, priority: "normal", message: "",
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  Object.assign(testState, { notifications: [], hasFreshResult: true, serverUpdatedAt: 1 });
  Object.assign(testState.app, { panicOpen: false, voiceOpen: false });
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("NotificationBannerHost", () => {
  it("espera datos reales, muestra un aviso nuevo y solo marca al elegir su acción", () => {
    testState.hasFreshResult = false;
    testState.notifications = [notification("Cache anterior", 0)];
    const view = render(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();
    testState.hasFreshResult = true;
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();

    testState.notifications = [notification("Es hora de hidratarte", 1)];
    testState.serverUpdatedAt = 2;
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.getByRole("status").textContent).toContain("Es hora de hidratarte");
    expect(testState.markAsRead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Abrir nutrición" }));
    expect(testState.markAsRead).toHaveBeenCalledWith("Es hora de hidratarte");
    expect(testState.app.navigate).toHaveBeenCalledWith("wellness-diet");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("salir y volver pide datos nuevos y muestra un solo resumen sin marcar leído", () => {
    const view = render(<NotificationBannerHost account="a" />);
    vi.mocked(Object.getOwnPropertyDescriptor(document, "hidden")?.get)?.mockReturnValue(true);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(testState.useNotifications).toHaveBeenLastCalledWith(false);
    testState.notifications = [notification("Uno", 1), notification("Dos", 2)];
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();

    vi.mocked(Object.getOwnPropertyDescriptor(document, "hidden")?.get)?.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(testState.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("status")).toBeNull();
    testState.serverUpdatedAt = 2;
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.getByRole("status").textContent).toContain("Tienes 2 notificaciones nuevas.");
    fireEvent.click(screen.getByRole("button", { name: "Ver notificaciones" }));
    expect(screen.getByRole("dialog", { name: "Notificaciones" })).toBeTruthy();
    expect(testState.markAsRead).not.toHaveBeenCalled();
  });

  it("no interrumpe SOS ni voz y cerrar el banner no borra el aviso", () => {
    const view = render(<NotificationBannerHost account="a" />);
    testState.app.panicOpen = true;
    testState.app.voiceOpen = true;
    testState.notifications = [notification("Medicamentos", 1, "medication_reminder")];
    testState.serverUpdatedAt = 2;
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();
    testState.app.panicOpen = false;
    view.rerender(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();
    testState.app.voiceOpen = false;
    view.rerender(<NotificationBannerHost account="a" />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(testState.markAsRead).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
    view.unmount();
    render(<NotificationBannerHost account="a" />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
