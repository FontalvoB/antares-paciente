import { IonBadge, IonButton, IonIcon } from "@ionic/react";
import { useCallback, useContext } from "react";
import { notificationsOutline, star } from "ionicons/icons";
import { NotificationAnchor } from "../../../components/notifications/notification-anchor";
import { useNotifications } from "../../../hooks/useNotifications";
import { useI18n } from "../../../i18n/I18nContext";

/** Tope del contador visible, igual que el centro de notificaciones. */
const MAX_VISIBLE_UNREAD = 99;

/** Desde aquí la ficha se abrevia para que la fila de 320 px no se desborde. */
const COMPACT_FROM = 10_000;

/**
 * Número de la ficha: exacto hasta 9.999 y abreviado (12 K, 1,2 M) desde
 * 10.000. El valor exacto siempre va en el nombre accesible de la ficha.
 */
function compactCount(value: number, lang: string): string {
  const locale = lang === "en" ? "en-US" : "es-CO";
  const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  if (Math.abs(value) < COMPACT_FROM) return plain.format(value);
  const short = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (Math.abs(value) < 1_000_000) return `${short.format(Math.trunc(value / 100) / 10)}K`;
  return `${short.format(Math.trunc(value / 100_000) / 10)}M`;
}

/**
 * Campana con el conteo real de avisos sin leer (AWA-221). Es un componente
 * aparte porque `useNotifications` consulta al servidor: solo se monta con
 * una sesión real.
 */
export function NotificationsBell({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const registerAnchor = useContext(NotificationAnchor);
  // El globo va en la misma fila, no dentro del botón con otros controles.
  const attach = useCallback((button: HTMLIonButtonElement | null) => {
    registerAnchor?.(button?.parentElement ?? null);
  }, [registerAnchor]);
  const { unreadCount } = useNotifications();
  const unread = Math.max(0, unreadCount);
  return (
    <IonButton
      ref={attach}
      className="hm2-toolbar-button hm2-bell"
      aria-label={unread > 0
        ? t("Abrir notificaciones, {count} sin leer", { count: String(unread) })
        : t("Abrir notificaciones")}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-unread={unread}
      onClick={onOpen}
    >
      <IonIcon slot="icon-only" icon={notificationsOutline} aria-hidden="true" />
      {unread > 0 && (
        <IonBadge className="hm2-bell-badge" aria-hidden="true">
          {unread > MAX_VISIBLE_UNREAD ? `${MAX_VISIBLE_UNREAD}+` : String(unread)}
        </IonBadge>
      )}
    </IonButton>
  );
}

/**
 * Estrella de puntos: abre «Tus puntos» (AWA-218). El nombre accesible
 * conserva el saldo exacto aunque la ficha lo abrevie.
 */
export function HomePoints({ points, onOpen }: { points: number | null; onOpen: () => void }) {
  const { t, lang } = useI18n();
  if (points === null) return null;
  const count = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 0 }).format(points);
  return (
    <IonButton className="hm2-stat" aria-label={t("Puntos {count}. Ver detalle", { count })} onClick={onOpen}>
      <IonIcon slot="start" icon={star} aria-hidden="true" />
      <span aria-hidden="true">{compactCount(points, lang)}</span>
    </IonButton>
  );
}
