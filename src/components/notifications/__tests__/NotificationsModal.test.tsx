/**
 * Tests de NotificationsModal (Fase 11, tarea 2.5).
 *
 * Se mockean el hook (misma ruta que importa el modal), la navegación y el
 * i18n: el modal solo agrupa "Hoy"/"Esta semana", pinta iconos temáticos y
 * hace deep-link clínico al tocar. Cobertura: agrupación temporal, punto de
 * no leída, mark-as-read + navegación por prefijo, "marcar todas" y estados
 * loading/error/empty. Los helpers puros se prueban sin DOM.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { useEffect, type ReactNode } from "react";

import type { InAppNotification } from "../../../services/notifications/types";

const hookState = vi.hoisted(() => ({
  notifications: [] as InAppNotification[],
  unreadCount: 0,
  isLoading: false,
  isError: false,
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  refresh: vi.fn(),
}));

const translatedKeys = vi.hoisted(() => new Set<string>());
const navigateMock = vi.fn();
const openTestsMock = vi.fn();

vi.mock("../../../hooks/useNotifications", () => ({
  useNotifications: () => hookState,
}));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ navigate: navigateMock, openTests: openTestsMock }),
}));

vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (key: string, params?: Record<string, string>) => {
      translatedKeys.add(key);
      return key.replace(/\{(\w+)\}/g, (_, name: string) => params?.[name] ?? name);
    },
  }),
}));

// IonModal no monta su contenido en happy-dom (overlay nativo sin ion-app):
// se sustituye el shell Ionic por contenedores planos. La lógica bajo prueba
// (agrupación, deep-links, acciones) vive en el modal, no en Ionic.
vi.mock("@ionic/react", () => ({
  IonBadge: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  IonButton: ({
    children,
    onClick,
  }: {
    children?: ReactNode;
    onClick?: () => void;
  }) => <button onClick={onClick}>{children}</button>,
  IonContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  IonIcon: () => <span />,
  IonModal: ({ children, isOpen, onWillPresent }: { children?: ReactNode; isOpen?: boolean; onWillPresent?: () => void }) => {
    useEffect(() => { if (isOpen) onWillPresent?.(); }, [isOpen, onWillPresent]);
    return <div>{children}</div>;
  },
  IonSkeletonText: () => <span />,
}));

import { NotificationsModal, themeForNotification, formatNotificationTime } from "../NotificationsModal";
import { resolveNotificationTarget, notificationActionLabel, requiresAction } from "../notification-presentation";

function notif(
  overrides: Partial<InAppNotification> & { id: string },
): InAppNotification {
  return {
    type: "appointment_reminder",
    title: "Título",
    message: "Mensaje",
    priority: "normal",
    channel: "inapp",
    sentAt: new Date().toISOString(),
    readAt: null,
    ...overrides,
  };
}

describe("resolveNotificationTarget - deep links del mapa v5.1", () => {
  it.each([
    ["appointment_reminder", "home"],
    ["appointment_video_soon", "home"],
    ["medication_reminder", "medications"],
    ["chat_followup", "home"],
    ["community_reply", "home"],
    ["club_event", "home"],
    ["hydration_nudge", "wellness-diet"],
    ["nutrition_plan", "wellness-diet"],
    ["streak_milestone", "protocol"],
    ["racha_semanal", "protocol"],
  ])("resuelve %s en %s", (type, target) => {
    expect(resolveNotificationTarget(type)).toBe(target);
  });

  it("tipos desconocidos y logros locales no navegan", () => {
    expect(resolveNotificationTarget("achievement_earned")).toBeNull();
    expect(resolveNotificationTarget("promo_xyz")).toBeNull();
  });

  it("Comunidad sigue en Próximamente: sus avisos no abren la pantalla de comunidad", () => {
    for (const type of ["community_reply", "club_event"]) {
      expect(resolveNotificationTarget(type)).not.toBe("com");
    }
  });
});

describe("themeForNotification — iconos temáticos", () => {
  it("asigna tono por familia del código", () => {
    expect(themeForNotification("appointment_reminder").tone).toBe("appt");
    expect(themeForNotification("appointment_video_soon").tone).toBe("appt");
    expect(themeForNotification("hydration_nudge").tone).toBe("hyd");
    expect(themeForNotification("nutrition_plan").tone).toBe("nut");
    expect(themeForNotification("streak_milestone").tone).toBe("streak");
    expect(themeForNotification("chat_followup").tone).toBe("chat");
    expect(themeForNotification("community_reply").tone).toBe("com");
    expect(themeForNotification("club_event").tone).toBe("com");
    expect(themeForNotification("alert_lab").tone).toBe("alert");
    expect(themeForNotification("unknown_xyz").tone).toBe("default");
  });
});

describe("notificationActionLabel — acción concreta por aviso (AWA-221)", () => {
  it.each([
    ["health_test_reminder", "Continuar cuestionarios"],
    ["medication_reminder", "Abrir control de medicamentos"],
    ["hydration_nudge", "Abrir nutrición"],
    ["nutrition_plan", "Abrir nutrición"],
    ["streak_milestone", "Abrir protocolo"],
  ])("%s → %s", (type, label) => {
    expect(notificationActionLabel(type)).toBe(label);
  });

  it("sin destino no hay acción ni destino inventado", () => {
    for (const type of ["promo_xyz", "achievement_earned", "community_reply", "chat_followup", "appointment_reminder"]) {
      expect(notificationActionLabel(type)).toBeNull();
    }
  });
});

describe("requiresAction — prioridad de lo accionable", () => {
  const base = { type: "promo_xyz", priority: "normal", readAt: null as string | null };
  it("prioriza sin leer con prioridad alta o recordatorio accionable", () => {
    expect(requiresAction({ ...base, priority: "high" })).toBe(true);
    expect(requiresAction({ ...base, priority: "URGENT" })).toBe(true);
    for (const type of ["health_test_reminder", "medication_reminder", "hydration_nudge"]) {
      expect(requiresAction({ ...base, type })).toBe(true);
    }
  });
  it("no prioriza lo ya leído, lo informativo ni las celebraciones", () => {
    expect(requiresAction({ ...base, priority: "high", readAt: "2026-10-15T10:00:00.000Z" })).toBe(false);
    expect(requiresAction({ ...base, type: "streak_milestone" })).toBe(false);
    expect(requiresAction({ ...base, type: "nutrition_plan" })).toBe(false);
    expect(requiresAction(base)).toBe(false);
  });
});

describe("formatNotificationTime — tiempos relativos", () => {
  const t = (key: string, params?: Record<string, string>) =>
    key.replace(/\{(\w+)\}/g, (_, name: string) => params?.[name] ?? name);
  const now = new Date("2026-09-24T12:00:00.000Z").getTime();

  it("minutos, horas, ayer y fecha larga", () => {
    expect(formatNotificationTime("2026-09-24T11:50:00.000Z", t, now)).toBe(
      "hace 10 min",
    );
    expect(formatNotificationTime("2026-09-24T09:00:00.000Z", t, now)).toBe(
      "hace 3 h",
    );
    expect(formatNotificationTime("2026-09-23T10:00:00.000Z", t, now)).toBe(
      "Ayer",
    );
    expect(formatNotificationTime("2026-09-10T10:00:00.000Z", t, now)).toBe(
      "10/09/2026",
    );
  });
});

describe("NotificationsModal — agrupación y acciones", () => {
  beforeEach(() => {
    translatedKeys.clear();
    // Jueves fijo: hace tres días pertenece a la misma semana también en CI.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
    hookState.notifications = [
      notif({
        id: "n-today",
        type: "appointment_reminder",
        title: "Cita hoy 3:00 PM",
        sentAt: new Date().toISOString(),
        readAt: null,
      }),
      notif({
        id: "n-week",
        type: "hydration_nudge",
        title: "Hidratación",
        sentAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        readAt: "2026-09-20T10:00:00.000Z",
      }),
    ];
    hookState.unreadCount = 1;
    hookState.isLoading = false;
    hookState.isError = false;
    hookState.markAsRead.mockResolvedValue(undefined);
    hookState.markAllAsRead.mockResolvedValue(undefined);
    hookState.markAsRead.mockClear();
    hookState.markAllAsRead.mockClear();
    hookState.refresh.mockClear();
    navigateMock.mockClear();
    openTestsMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("recarga los avisos al reabrir el centro sin reiniciar la app", () => {
    const view = render(<NotificationsModal isOpen={false} onClose={() => {}} />);
    expect(hookState.refresh).not.toHaveBeenCalled();
    view.rerender(<NotificationsModal isOpen onClose={() => {}} />);
    expect(hookState.refresh).toHaveBeenCalledOnce();
    view.rerender(<NotificationsModal isOpen={false} onClose={() => {}} />);
    view.rerender(<NotificationsModal isOpen onClose={() => {}} />);
    expect(hookState.refresh).toHaveBeenCalledTimes(2);
  });

  it("agrupa en Hoy (24 h) y Esta semana", () => {
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(screen.getByText("Hoy")).toBeTruthy();
    expect(screen.getByText("Esta semana")).toBeTruthy();
    expect(screen.getByText("Cita hoy 3:00 PM")).toBeTruthy();
    expect(screen.getByText("Hidratación")).toBeTruthy();
  });

  it("coloca una notificación de septiembre en Anteriores en octubre", () => {
    hookState.notifications = [notif({ id: "old", sentAt: "2026-09-24T12:00:00Z", title: "Aviso antiguo" })];
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-08T12:00:00Z"));
    try {
      render(<NotificationsModal isOpen onClose={() => {}} />);
      expect(screen.getByText("Anteriores")).toBeTruthy();
      expect(screen.queryByText("Esta semana")).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("el recordatorio de evaluación abre el flujo de tests", () => {
    hookState.notifications = [notif({ id: "test", type: "health_test_reminder", title: "Evaluación pendiente" })];
    render(<NotificationsModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByText("Evaluación pendiente"));
    expect(openTestsMock).toHaveBeenCalledOnce();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("al tocar una cita la marca como leída y navega a Inicio", () => {
    const onClose = vi.fn();
    render(<NotificationsModal isOpen onClose={onClose} />);
    fireEvent.click(screen.getByText("Cita hoy 3:00 PM"));
    expect(hookState.markAsRead).toHaveBeenCalledWith("n-today");
    expect(onClose).toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith("home");
  });

  it("al tocar hidratación navega a Nutrición", () => {
    render(<NotificationsModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByText("Hidratación"));
    expect(hookState.markAsRead).toHaveBeenCalledWith("n-week");
    expect(navigateMock).toHaveBeenCalledWith("wellness-diet");
  });

  it.each(["medianoche", "visibilitychange", "focus", "pageshow"])(
    "reagrupa la misma lista abierta de 23:59 a 00:01 (%s)",
    (trigger) => {
      vi.useRealTimers();
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 9, 15, 23, 59));
      hookState.notifications = [
        notif({ id: "med", type: "medication_reminder", title: "Recordatorio" }),
      ];
      render(<NotificationsModal isOpen onClose={() => {}} />);
      expect(screen.getByRole("region", { name: "Requieren tu acción" }).textContent).toContain("Recordatorio");

      act(() => {
        if (trigger === "medianoche") vi.advanceTimersByTime(120_000);
        else {
          vi.setSystemTime(new Date(2026, 9, 16, 0, 1));
          (trigger === "visibilitychange" ? document : window).dispatchEvent(new Event(trigger));
        }
      });

      expect(screen.queryByText("Requieren tu acción")).toBeNull();
      expect(screen.getByRole("region", { name: "Esta semana" }).textContent).toContain("Recordatorio");
      expect(screen.getAllByText("Recordatorio")).toHaveLength(1);
      expect(hookState.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it("conserva avisos antiguos sin elevarlos ni mostrar estrellas del servidor", () => {
    hookState.notifications = [
      notif({ id: "old", type: "health_test_reminder", priority: "urgent", title: "Evaluación", sentAt: "2026-09-24T12:00:00Z" }),
      notif({ id: "award", type: "level_up", title: "⭐ Nivel nuevo", message: "🌟 Cambiaste de nivel", sentAt: "2026-09-15T12:00:00Z" }),
    ];
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(screen.queryByText("Requieren tu acción")).toBeNull();
    const previous = screen.getByRole("region", { name: "Anteriores" });
    expect(previous.textContent).toContain("Evaluación");
    expect(previous.textContent).toContain("Nivel nuevo");
    expect(previous.textContent).not.toMatch(/[⭐🌟]/u);
    expect(themeForNotification("health_test_reminder").icon).not.toEqual(themeForNotification("level_up").icon);
  });

  it("pone primero «Requieren tu acción» sin repetir el aviso en su grupo de fecha", () => {
    hookState.notifications = [
      notif({ id: "info", type: "promo_xyz", title: "Novedad", sentAt: new Date().toISOString() }),
      notif({ id: "med", type: "medication_reminder", title: "Toma tu medicamento", sentAt: new Date().toISOString() }),
      notif({ id: "read-med", type: "medication_reminder", title: "Medicamento tomado", readAt: "2026-10-15T11:00:00.000Z", sentAt: new Date().toISOString() }),
    ];
    render(<NotificationsModal isOpen onClose={() => {}} />);
    const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["Requieren tu acción", "Hoy"]);
    const action = screen.getByRole("region", { name: "Requieren tu acción" });
    expect(action.textContent).toContain("Toma tu medicamento");
    expect(action.textContent).not.toContain("Novedad");
    expect(screen.getAllByText("Toma tu medicamento")).toHaveLength(1);
    // La acción concreta se ve en la tarjeta y lleva a un destino ya publicado.
    expect(action.textContent).toContain("Abrir control de medicamentos →");
    fireEvent.click(screen.getByText("Toma tu medicamento"));
    expect(hookState.markAsRead).toHaveBeenCalledWith("med");
    expect(navigateMock).toHaveBeenCalledWith("medications");
  });

  it("una racha lleva al protocolo y un aviso sin destino no navega ni muestra acción", () => {
    hookState.notifications = [
      notif({ id: "streak", type: "streak_milestone", title: "Racha de 7 días", readAt: "2026-10-15T11:00:00.000Z" }),
      notif({ id: "promo", type: "promo_xyz", title: "Novedad", readAt: "2026-10-15T11:00:00.000Z" }),
    ];
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(screen.getAllByText(/→$/)).toHaveLength(1);
    fireEvent.click(screen.getByText("Racha de 7 días"));
    expect(navigateMock).toHaveBeenLastCalledWith("protocol");
    navigateMock.mockClear();
    fireEvent.click(screen.getByText("Novedad"));
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each(["local-achievement:streak-5", "remote"])("expone solo la lectura del logro %s", id => {
    const onClose = vi.fn();
    const item = notif({ id, type: "achievement_earned", title: "Mi logro", message: "Cinco días" });
    hookState.notifications = [item];
    const view = render(<NotificationsModal isOpen onClose={onClose} />);
    expect(screen.queryByText(/Compartir logro/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Mi logro.*Cinco días.*Marcar como leída/ }));
    expect(hookState.markAsRead).toHaveBeenCalledWith(id);
    expect(onClose).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
    hookState.notifications = [{ ...item, readAt: new Date().toISOString() }];
    view.rerender(<NotificationsModal isOpen onClose={onClose} />);
    expect(screen.getByRole("article").textContent).toContain("Cinco días");
    expect(screen.queryByRole("button", { name: /Mi logro/ })).toBeNull();
  });

  it("translates canonical server labels once and preserves localized achievement copy", () => {
    hookState.notifications.push(notif({
      id: "local-achievement:streak-5", type: "achievement_earned",
      title: "5 days of consistency", message: "I earned a streak milestone in my program.",
    }));
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(screen.getByText("5 days of consistency")).toBeTruthy();
    expect(screen.getByText("I earned a streak milestone in my program.")).toBeTruthy();
    expect(translatedKeys.has("Hidratación")).toBe(true);
    expect(translatedKeys.has("5 days of consistency")).toBe(false);
    expect(translatedKeys.has("I earned a streak milestone in my program.")).toBe(false);
  });

  it("botón superior marca todas como leídas", () => {
    render(<NotificationsModal isOpen onClose={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar todas como leídas" }),
    );
    expect(hookState.markAllAsRead).toHaveBeenCalled();
  });

  it("ofrece reintentar cuando el servidor rechaza una lectura", async () => {
    hookState.markAllAsRead.mockRejectedValueOnce(new Error("403"));
    render(<NotificationsModal isOpen onClose={() => {}} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Marcar todas como leídas" })));
    expect(screen.getByRole("alert").textContent).toContain("pendientes");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reintentar" })));
    expect(hookState.markAllAsRead).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sin botón de marcar todo cuando no hay no leídas", () => {
    hookState.unreadCount = 0;
    hookState.notifications = hookState.notifications.map((n) => ({
      ...n,
      readAt: "2026-09-24T10:00:00.000Z",
    }));
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(
      screen.queryByRole("button", { name: "Marcar todas como leídas" }),
    ).toBeNull();
  });

  it("loading muestra skeletons y error muestra reintento", () => {
    hookState.isLoading = true;
    hookState.notifications = [];
    const { unmount } = render(
      <NotificationsModal isOpen onClose={() => {}} />,
    );
    expect(document.querySelector(".nt-loading")).toBeTruthy();
    unmount();
    cleanup();

    hookState.isLoading = false;
    hookState.isError = true;
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(
      screen.getByText("No pudimos cargar tus notificaciones"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Reintentar"));
    expect(hookState.refresh).toHaveBeenCalled();
  });

  it("sin avisos muestra el estado vacío honesto", () => {
    hookState.notifications = [];
    hookState.unreadCount = 0;
    render(<NotificationsModal isOpen onClose={() => {}} />);
    expect(screen.getByText("No tienes notificaciones")).toBeTruthy();
    hookState.refresh.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(hookState.refresh).toHaveBeenCalledOnce();
  });
});
