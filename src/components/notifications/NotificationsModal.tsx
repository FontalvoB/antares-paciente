import { PatientSheet } from "../shell/PatientSheet";
import { useEffect, useMemo, useState } from "react";
import "./notifications-modal.css";
import {
  IonBadge,
  IonButton,
  IonContent,
  IonIcon,
  IonSkeletonText,
} from "@ionic/react";
import {
  calendarOutline,
  clipboardOutline,
  listOutline,
  ribbonOutline,
  chatbubbleEllipsesOutline,
  checkmarkDoneOutline,
  flameOutline,
  medicalOutline,
  notificationsOutline,
  peopleOutline,
  refreshOutline,
  restaurantOutline,
  shieldCheckmarkOutline,
  trophyOutline,
  videocamOutline,
  warningOutline,
} from "ionicons/icons";
import { waterGlass } from "../icons/water-glass";
import { useI18n } from "../../i18n/I18nContext";
import { useApp } from "../../context/AppContext";
import { useNotifications } from "../../hooks/useNotifications";
import { formatDateForDisplay } from "../../utils/dates";
import { notificationActionLabel, requiresAction, resolveNotificationTarget } from "./notification-presentation";

import type { InAppNotification } from "../../services/notifications/types";

/** Agrupa por día local y conserva el historial de lectura del servidor. */
interface IconTheme {
  icon: string;
  tone: string;
}

/** Icono temático + tono pastel según el código del aviso. */
export function themeForNotification(type: string): IconTheme {
  if (type.startsWith("safety_")) return { icon: shieldCheckmarkOutline, tone: "alert" };
  if (type.startsWith("health_test") || type.startsWith("assessment")) return { icon: clipboardOutline, tone: "appt" };
  if (type.includes("protocol")) return { icon: listOutline, tone: "nut" };
  if (type.startsWith("level") || type.startsWith("rank")) return { icon: ribbonOutline, tone: "streak" };
  if (type === "medication_reminder") return { icon: medicalOutline, tone: "default" };
  if (
    type.startsWith("appointment_video") ||
    type.startsWith("appointment_telemedicina")
  )
    return { icon: videocamOutline, tone: "appt" };
  if (type.startsWith("appointment_"))
    return { icon: calendarOutline, tone: "appt" };
  if (type.startsWith("hydration_")) return { icon: waterGlass, tone: "hyd" };
  if (type.startsWith("nutrition_"))
    return { icon: restaurantOutline, tone: "nut" };
  if (
    type.startsWith("streak_") ||
    type.startsWith("racha_") ||
    type.startsWith("achievement_")
  )
    return { icon: trophyOutline, tone: "streak" };
  if (type.startsWith("chat_"))
    return { icon: chatbubbleEllipsesOutline, tone: "chat" };
  if (type.startsWith("community_") || type.startsWith("club_"))
    return { icon: peopleOutline, tone: "com" };
  if (type.startsWith("alert_") || type.startsWith("alerta_"))
    return { icon: shieldCheckmarkOutline, tone: "alert" };
  if (type.startsWith("warning_") || type.startsWith("risk_"))
    return { icon: warningOutline, tone: "alert" };
  if (type.startsWith("fire_") || type.startsWith("flame_"))
    return { icon: flameOutline, tone: "streak" };
  return { icon: notificationsOutline, tone: "default" };
}

const ACTION_GROUP = "Requieren tu acción";

/** Marca temporal relativa ("hace {n} min", "Ayer", fecha dd/mm/aaaa). */
export function formatNotificationTime(
  sentAt: string,
  t: (source: string, params?: Record<string, string>) => string,
  now: number = Date.now(),
): string {
  const sent = new Date(sentAt).getTime();
  if (Number.isNaN(sent)) return formatDateForDisplay(sentAt.slice(0, 10));
  const diff = Math.max(0, now - sent);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return t("hace un momento");
  if (minutes < 60) return t("hace {n} min", { n: String(minutes) });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("hace {n} h", { n: String(hours) });
  const days = Math.floor(hours / 24);
  if (days < 2) return t("Ayer");
  if (days < 7) return t("hace {n} días", { n: String(days) });
  // formatDateForDisplay opera sobre YYYY-MM-DD (nunca el datetime wire).
  return formatDateForDisplay(sentAt.slice(0, 10));
}

export interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Permite retirar el modal después de que Ionic libere el fondo y el foco. */
  onDismiss?: () => void;
}

export function NotificationsModal({
  isOpen,
  onClose,
  onDismiss,
}: NotificationsModalProps) {
  const { t } = useI18n();
  const { navigate, openTests } = useApp();
  const {
    notifications,
    unreadCount,
    isLoading,
    hasFreshResult,
    isError,
    markAsRead,
    markAllAsRead,
    refresh,
  } = useNotifications();

  // El WebView puede suspender el temporizador mientras la app está en segundo plano.
  const [dayStart, setDayStart] = useState(() => new Date().setHours(0, 0, 0, 0));
  useEffect(() => {
    if (!isOpen) return;
    let timer: number;
    const syncDay = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now).setHours(24, 0, 0, 0);
      setDayStart(new Date(now).setHours(0, 0, 0, 0));
      timer = window.setTimeout(syncDay, midnight - now.getTime());
    };
    syncDay();
    document.addEventListener("visibilitychange", syncDay);
    window.addEventListener("focus", syncDay);
    window.addEventListener("pageshow", syncDay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncDay);
      window.removeEventListener("focus", syncDay);
      window.removeEventListener("pageshow", syncDay);
    };
  }, [isOpen]);

  const groups = useMemo(() => {
    if (!isOpen) return [];
    const now = new Date();
    const weekStart = new Date(dayStart);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const buckets: Record<string, InAppNotification[]> = { [ACTION_GROUP]: [], Hoy: [], "Esta semana": [], Anteriores: [] };
    for (const item of notifications) {
      const sent = new Date(item.sentAt).getTime();
      // Lo que requiere acción va primero y no se repite en su grupo de fecha.
      // El contrato no incluye caducidad. No arrastrar recordatorios de días anteriores.
      const today = sent >= dayStart && sent <= now.getTime();
      let key = "Anteriores";
      if (today) key = requiresAction(item) ? ACTION_GROUP : "Hoy";
      else if (sent >= weekStart.getTime() && sent < dayStart) key = "Esta semana";
      buckets[key].push(item);
    }
    return Object.entries(buckets).filter(([, items]) => items.length > 0);
  }, [notifications, isOpen, dayStart]);

  // Con cache previa, un refetch fallido conserva la lista (patrón
  // useMetricsHistory): loading/error a pantalla completa solo sin datos.
  const showLoading = isLoading && notifications.length === 0;
  const showError = !showLoading && isError && notifications.length === 0;

  const handleSelect = (item: InAppNotification) => {
    // La lectura es best-effort: un fallo de red no bloquea la navegación.
    void markAsRead(item.id).catch(() => {});
    if (item.type.startsWith("achievement_")) return;
    const target = resolveNotificationTarget(item.type);
    onClose();
    if (item.type === "health_test_reminder") openTests();
    else if (target) navigate(target);
  };

  const [markState, setMarkState] = useState<"idle" | "saving" | "failed">("idle");
  const handleMarkAll = async () => {
    if (markState === "saving") return;
    setMarkState("saving");
    try {
      await markAllAsRead();
      setMarkState("idle");
    } catch {
      setMarkState("failed");
    }
  };

  return (
    <PatientSheet
      isOpen={isOpen}
      onRequestClose={onClose}
      onDidDismiss={onDismiss ?? onClose}
      onWillPresent={refresh}
      className="notifications-modal"
      headingId="nt-sheet-title"
      heading={<>{t("Notificaciones")}{unreadCount > 0 && (
        <IonBadge className="nt-count" aria-hidden="true">
          {unreadCount > 99 ? "99+" : String(unreadCount)}
        </IonBadge>
      )}</>}
    >
      <IonContent>
        <div className="nt-sheet" data-vita-unread={hasFreshResult ? unreadCount : undefined}>
          <div className="nt-kicker">{t("Tus avisos de salud")}</div>
          {markState === "failed" && unreadCount > 0 && (
            <p role="alert" className="nt-mark-error">
              {t("Algunos avisos siguen sin leer. Reintenta para marcar solo los pendientes.")}
            </p>
          )}
          {unreadCount > 0 && !showLoading && !showError && (
            <IonButton
              fill="clear"
              size="small"
              className="nt-mark-all"
              disabled={markState === "saving"}
              onClick={handleMarkAll}
            >
              <IonIcon slot="start" icon={markState === "failed" ? refreshOutline : checkmarkDoneOutline} />
              {markState === "failed" ? t("Reintentar") : t("Marcar todas como leídas")}
            </IonButton>
          )}

          {showLoading ? (
            <div className="nt-loading" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="nt-card nt-skeleton">
                  <IonSkeletonText
                    animated
                    style={{ width: 44, height: 44, borderRadius: 14 }}
                  />
                  <div className="nt-skeleton-body">
                    <IonSkeletonText
                      animated
                      style={{ width: "68%", height: 15 }}
                    />
                    <IonSkeletonText
                      animated
                      style={{ width: "92%", height: 11 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : showError ? (
            <div className="nt-empty">
              <IonIcon icon={notificationsOutline} aria-hidden="true" />
              <p>{t("No pudimos cargar tus notificaciones")}</p>
              <IonButton size="small" onClick={refresh}>
                <IonIcon slot="start" icon={refreshOutline} />
                {t("Reintentar")}
              </IonButton>
            </div>
          ) : notifications.length === 0 ? (
            <div className="nt-empty">
              <IonIcon icon={notificationsOutline} aria-hidden="true" />
              <p>{t("No tienes notificaciones")}</p>
              <IonButton size="small" fill="clear" onClick={refresh}>
                <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
                {t("Actualizar")}
              </IonButton>
            </div>
          ) : (
            <>
              {groups.map(([label, items]) => (
                <section key={label} aria-label={t(label)}>
                  <h3 className="nt-section">{t(label)}</h3>
                  <div className="nt-list">
                    {items.map((item) => <NotificationCard key={item.id} item={item} onSelect={handleSelect} />)}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </IonContent>
    </PatientSheet>
  );
}

function NotificationCard({
  item,
  onSelect,
}: {
  item: InAppNotification;
  onSelect: (item: InAppNotification) => void;
}) {
  const { t } = useI18n();
  const theme = themeForNotification(item.type);
  const icon = theme.tone === "default" && /^[⭐🌟]/u.test(item.title) ? ribbonOutline : theme.icon;
  const unread = item.readAt === null;
  const action = notificationActionLabel(item.type);
  const localAchievement = item.id.startsWith("local-achievement:");
  const copy = (value: string) => (localAchievement ? value : t(value)).replace(/^[⭐🌟]\uFE0F?\s*/u, "");
  const title = copy(item.title);
  const message = copy(item.message);
  const achievement = item.type.startsWith("achievement_");
  const time = formatNotificationTime(item.sentAt, t);
  const readLabel = achievement && unread ? t("Marcar como leída") : null;
  const content = (
    <>
      <span className={`nt-ico nt-ico-${theme.tone}`} aria-hidden="true">
        <IonIcon icon={icon} />
      </span>
      <span className="nt-body">
        <span className="nt-title-row">
          <strong>{title}</strong>
          {unread && <i className="nt-dot" aria-hidden="true" />}
        </span>
        <span className="nt-msg">{message}</span>
        {action && <span className="nt-action">{t(action)} →</span>}
        {readLabel && <span className="nt-action">{readLabel}</span>}
        <time className="nt-time" dateTime={item.sentAt}>{time}</time>
      </span>
    </>
  );
  if (achievement && !unread) return <article className="nt-card">{content}</article>;
  return (
    <button
      type="button"
      className={`nt-card${unread ? " unread" : ""}`}
      onClick={() => onSelect(item)}
      aria-label={[title, message, time, unread && t("Sin leer"), readLabel || (action && t(action))].filter(Boolean).join(". ")}
    >
      {content}
    </button>
  );
}
