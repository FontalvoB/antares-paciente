import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { IonBadge, IonButton, IonIcon } from "@ionic/react";
import { close, notificationsOutline } from "ionicons/icons";
import { useApp } from "../../context/AppContext";
import { useNotifications } from "../../hooks/useNotifications";
import { useT } from "../../i18n/I18nContext";
import { NotificationsModal } from "./NotificationsModal";
import { readBannerHistory, saveBannerHistory, selectBanner, type NotificationBanner } from "./notification-banners";
import { notificationActionLabel, resolveNotificationTarget } from "./notification-presentation";

/** Se monta por sesión desde Shell. Solo el inbox y sus acciones marcan lectura. */
export function NotificationBannerHost({ account, anchor }: { account: string; anchor: HTMLElement | null }) {
  const t = useT();
  const { navigate, openTests, panicOpen, voiceOpen } = useApp();
  const [foreground, setForeground] = useState(() => !document.hidden);
  const [banner, setBanner] = useState<NotificationBanner | null>(null);
  const [inboxOpen, setInboxOpen] = useState<boolean | null>(null);
  const [tick, setTick] = useState(0);
  const [initialHistory] = useState(() => readBannerHistory(account));
  const active = useRef(foreground);
  const catchUp = useRef(true);
  const history = useRef(initialHistory);
  const { notifications, hasFreshResult, serverUpdatedAt, refresh, markAsRead } = useNotifications(foreground);
  const latestResult = useRef(serverUpdatedAt);
  const waitForResultAfter = useRef(0);
  useEffect(() => { latestResult.current = serverUpdatedAt; }, [serverUpdatedAt]);

  useEffect(() => {
    let mounted = true;
    let nativeActive = true;
    let nativeEventReceived = false;
    const sync = () => {
      if (!mounted) return;
      const next = nativeActive && !document.hidden;
      if (next === active.current) return;
      active.current = next;
      catchUp.current = true;
      waitForResultAfter.current = latestResult.current;
      setForeground(next);
      if (next) refresh();
    };
    document.addEventListener("visibilitychange", sync);
    const listener = Capacitor.isNativePlatform() ? NativeApp.addListener("appStateChange", ({ isActive }) => {
      nativeEventReceived = true;
      nativeActive = isActive;
      sync();
    }) : undefined;
    if (listener) void NativeApp.getState().then(({ isActive }) => {
      if (nativeEventReceived) return;
      nativeActive = isActive;
      sync();
    }).catch(() => {});
    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", sync);
      void listener?.then(handle => handle.remove()).catch(() => {});
    };
  }, [refresh]);

  useEffect(() => {
    if (!anchor || !foreground || !active.current || panicOpen || voiceOpen || inboxOpen !== null || banner ||
        !hasFreshResult || serverUpdatedAt <= waitForResultAfter.current ||
        document.querySelector("ion-modal.notifications-modal.show-modal")) return;
    const previous = history.current;
    const decision = selectBanner(notifications, previous, catchUp.current, Date.now());
    if (decision.retryAfter) {
      const timer = window.setTimeout(() => setTick(v => v + 1), decision.retryAfter);
      return () => window.clearTimeout(timer);
    }
    catchUp.current = false;
    history.current = decision.history;
    if (!previous || previous.cursor.sent !== decision.history.cursor.sent ||
        previous.cursor.ids.length !== decision.history.cursor.ids.length ||
        previous.shownAt !== decision.history.shownAt) {
      saveBannerHistory(account, decision.history);
    }
    if (decision.banner) setBanner(decision.banner);
  }, [account, anchor, foreground, panicOpen, voiceOpen, inboxOpen, banner, hasFreshResult, serverUpdatedAt, notifications, tick]);

  const canShowBubble = Boolean(anchor && foreground && !panicOpen && !voiceOpen);
  useEffect(() => {
    if (!banner) return;
    if (!canShowBubble) {
      setBanner(null);
      return;
    }
    const timer = window.setTimeout(() => setBanner(null), 12_000);
    return () => window.clearTimeout(timer);
  }, [banner, canShowBubble]);

  const item = banner?.kind === "notice" ? banner.item : null;
  const action = item ? notificationActionLabel(item.type) : null;
  const message = item
    ? t(item.title)
    : banner?.kind === "summary" && banner.count > 1
      ? t("Tienes {n} notificaciones nuevas.", { n: String(banner.count) })
      : t("Tienes una notificación nueva.");

  const activate = () => {
    if (!active.current || !canShowBubble) return;
    setBanner(null);
    if (!item || !action) {
      setInboxOpen(true);
      return;
    }
    // Respetar la misma acción del inbox, incluso si falla la lectura.
    void markAsRead(item.id).catch(() => {});
    if (item.type === "health_test_reminder") openTests();
    else {
      const target = resolveNotificationTarget(item.type);
      if (target) navigate(target);
    }
  };

  return (
    <>
      {/* Burbuja no modal: IonPopover capturaría el foco o los toques del
          contenido. El dock da un anclaje real sin simular un clic en Vita. */}
      {banner && anchor && canShowBubble && createPortal(
        <>
          <IonBadge className="aw-notification-bubble-badge" aria-hidden="true">
            {banner.kind === "notice" ? 1 : banner.count}
          </IonBadge>
          <aside className="aw-notification-bubble" aria-label={t("Notificaciones")}
            onKeyDown={event => { if (event.key === "Escape") setBanner(null); }}>
            <div className="aw-notification-bubble-copy">
              <IonIcon icon={notificationsOutline} aria-hidden="true" />
              <p role="status">{message}</p>
            </div>
            <IonButton fill="clear" type="button" className="aw-notification-bubble-close"
              aria-label={t("Cerrar")} onClick={() => setBanner(null)}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
            <IonButton fill="clear" type="button" className="aw-notification-bubble-action" onClick={activate}>
              {action ? t(action) : t("Ver notificaciones")}
            </IonButton>
          </aside>
        </>,
        anchor,
      )}
      {inboxOpen !== null && (
        <NotificationsModal isOpen={inboxOpen} onClose={() => setInboxOpen(false)} onDismiss={() => setInboxOpen(null)} />
      )}
    </>
  );
}
