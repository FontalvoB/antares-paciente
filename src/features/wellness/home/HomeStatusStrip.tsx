import { IonBadge, IonButton, IonChip, IonIcon, IonLabel } from "@ionic/react";
import { flame, notificationsOutline, star } from "ionicons/icons";
import { useNotifications } from "../../../hooks/useNotifications";
import { useI18n } from "../../../i18n/I18nContext";

/** Tope del contador visible, igual que el centro de notificaciones. */
const MAX_VISIBLE_UNREAD = 99;

/**
 * Campana con el conteo real de avisos sin leer (AWA-221). Es un componente
 * aparte porque `useNotifications` consulta al servidor: solo se monta con
 * una sesión real.
 */
function NotificationsBell({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const { unreadCount } = useNotifications();
  const unread = Math.max(0, unreadCount);
  return (
    <IonButton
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
 * Franja superior de Inicio (AWA-214/221): racha, puntos y campana.
 *
 * Cada dato aparece solo si se conoce: `streak` es la racha del plan
 * (`plan.streak`) y `points` el saldo confirmado por el servidor. Un `null`
 * oculta la ficha en lugar de pintar un 0 inventado. Sin `notifications` (sin
 * sesión) no hay campana.
 */
export function HomeStatusStrip({
  streak,
  points,
  notifications,
}: {
  streak: number | null;
  points: number | null;
  notifications?: { open: boolean; onOpen: () => void };
}) {
  const { t, lang } = useI18n();
  if (streak === null && points === null && !notifications) return null;
  const whole = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 0 });
  return (
    <div className="hm2-strip" role="group" aria-label={t("Tu progreso")}>
      <div className="hm2-strip-stats">
        {streak !== null && (
          <IonChip className="hm2-stat hm2-stat-streak">
            <IonIcon icon={flame} aria-hidden="true" />
            <IonLabel>{t("Racha {count}", { count: whole.format(streak) })}</IonLabel>
          </IonChip>
        )}
        {points !== null && (
          <IonChip className="hm2-stat hm2-stat-points">
            <IonIcon icon={star} aria-hidden="true" />
            <IonLabel>{t("Puntos {count}", { count: whole.format(points) })}</IonLabel>
          </IonChip>
        )}
      </div>
      {notifications && <NotificationsBell open={notifications.open} onOpen={notifications.onOpen} />}
    </div>
  );
}
