import { IonBadge, IonButton, IonChip, IonIcon, IonLabel } from "@ionic/react";
import { useCallback, useContext } from "react";
import { flame, notificationsOutline, star } from "ionicons/icons";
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
export function compactCount(value: number, lang: string): string {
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
        <IonBadge className="hm2-inbox-badge hm2-bell-badge" aria-hidden="true">
          {unread > MAX_VISIBLE_UNREAD ? `${MAX_VISIBLE_UNREAD}+` : String(unread)}
        </IonBadge>
      )}
    </IonButton>
  );
}

/**
 * Racha y puntos dentro de la fila única de la cabecera (AWA-214/221).
 *
 * Cada dato aparece solo si se conoce: `streak` es la racha del plan
 * (`plan.streak`) y `points` el saldo confirmado por el servidor. Un `null`
 * oculta la ficha en lugar de pintar un 0 inventado. La etiqueta se ve junto
 * al icono, y el nombre accesible conserva el valor exacto.
 * Este bloque es el único que cede ancho: los botones conservan su tamaño.
 */
export function HomeToolbarStats({ streak, points }: { streak: number | null; points: number | null }) {
  const { t, lang } = useI18n();
  const whole = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 0 });
  const hasStats = streak !== null || points !== null;
  return (
    <div className="hm2-toolbar-stats" role={hasStats ? "group" : undefined} aria-label={hasStats ? t("Tu progreso") : undefined}>
      {streak !== null && (
        <IonChip className="hm2-stat hm2-stat-streak" role="img" aria-label={t("Racha {count}", { count: whole.format(streak) })}>
          <span className="hm2-stat-caption" aria-hidden="true">
            <IonIcon icon={flame} />
            {t("Racha")}
          </span>
          <IonLabel className="hm2-stat-value" aria-hidden="true">{compactCount(streak, lang)}</IonLabel>
        </IonChip>
      )}
      {points !== null && (
        <IonChip className="hm2-stat hm2-stat-points" role="img" aria-label={t("Puntos {count}", { count: whole.format(points) })}>
          <span className="hm2-stat-caption" aria-hidden="true">
            <IonIcon icon={star} />
            {t("Puntos")}
          </span>
          <IonLabel className="hm2-stat-value" aria-hidden="true">{compactCount(points, lang)}</IonLabel>
        </IonChip>
      )}
    </div>
  );
}
