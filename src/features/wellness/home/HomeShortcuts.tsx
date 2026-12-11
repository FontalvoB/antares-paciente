import { IonBadge, IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonModal } from "@ionic/react";
import { checkboxOutline, chevronForward, close, flagOutline, lockClosedOutline, mailOutline, medkit, notificationsOutline } from "ionicons/icons";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import heartArt from "../../../assets/explore/heart.webp";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import { CAPABILITIES, type CapabilityId } from "../explore/capabilities";
import { CapabilityArtwork } from "../explore/ExploreSheet";
import type { VitaSuggestion } from "../vita/vita-suggestions";

const SHORTCUTS = [
  { id: "nutrition", label: "Nutrición" },
  { id: "exercise", label: "Ejercicio" },
  { id: "protocol", label: "Hidratación", action: "hydration" },
  { id: "vitals", label: "Signos vitales", art: heartArt },
  { id: "close-day", label: "Cierre del día" },
  { id: "protocol", label: "Hoy te queda", action: "remaining" },
] as const satisfies readonly { id: CapabilityId; label: string; art?: string; action?: "hydration" | "remaining" }[];

export function HomeShortcuts({
  open, onClose, onDidDismiss, onNavigate, onHydration, onRemaining, onInbox, onAskVita, onPanic, suggestion, inboxCount,
}: {
  open: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
  onNavigate: (screen: Screen) => void;
  onHydration: () => void;
  onRemaining: () => void;
  onInbox: () => void;
  onAskVita: () => void;
  onPanic: () => void;
  suggestion: VitaSuggestion | null;
  inboxCount: number;
}) {
  const { t } = useI18n();
  const links = [
    { label: "Mi objetivo", icon: flagOutline, open: () => onNavigate("wellness-goal") },
    { label: "Bandeja", icon: mailOutline, open: onInbox, count: inboxCount },
    { label: "Notificaciones", icon: notificationsOutline, open: () => onNavigate("wellness-notifications") },
    { label: "Privacidad y datos", icon: lockClosedOutline, open: () => onNavigate("wellness-privacy") },
  ] as const;

  return (
    <IonModal className="hm2-shortcuts" aria-labelledby="hm2-shortcuts-title" isOpen={open} onDidDismiss={onDidDismiss}>
      <div className="hm2-shortcuts-shell">
        <div className="hm2-shortcuts-toolbar">
          <IonButton className="hm2-shortcuts-close" fill="clear" aria-label={t("Cerrar")} onClick={onClose}>
            <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
          </IonButton>
          <IonButton className="hm2-sos" data-sos-access onClick={onPanic} aria-label={t("Abrir SOS de emergencia")}>
            <IonIcon slot="start" icon={medkit} aria-hidden="true" />
            SOS
          </IonButton>
        </div>
        <IonContent className="hm2-shortcuts-content">
        <div className="hm2-shortcuts-panel">
          <header className="hm2-shortcuts-header">
            <h2 id="hm2-shortcuts-title">{t("Accesos")}</h2>
          </header>
          <IonButton fill="clear" className="hm2-shortcuts-suggestion" onClick={onAskVita} aria-haspopup="dialog">
            <span className="hm2-shortcuts-pearl" aria-hidden="true"><img src={pearlSrc} alt="" /></span>
            <span className="hm2-shortcuts-suggestion-copy">
              <span>{t("Vita sugiere")}</span>
              <strong>{suggestion ? t(suggestion.text, suggestion.params) : t("Pregúntale a Vita")}</strong>
            </span>
            <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
          </IonButton>
          <ul className="hm2-shortcuts-grid">
            {SHORTCUTS.map((tile) => {
              const capability = CAPABILITIES.find((item) => item.id === tile.id);
              if (!capability || capability.status !== "available" || !("screen" in capability.target)) return null;
              const target = capability.target.screen;
              const activate = "action" in tile
                ? tile.action === "hydration" ? onHydration : onRemaining
                : () => onNavigate(target);
              return (
                <li key={tile.label}>
                  <IonButton fill="clear" onClick={activate} aria-haspopup={"action" in tile && tile.action === "remaining" ? "dialog" : undefined}>
                    <span className="hm2-shortcuts-tile">
                      {"art" in tile
                        ? <span className="hm2-shortcuts-art"><img src={tile.art} width={52} height={52} alt="" /></span>
                        : tile.label === "Hoy te queda"
                          ? <span className="hm2-shortcuts-art hm2-shortcuts-art-icon"><IonIcon icon={checkboxOutline} aria-hidden="true" /></span>
                          : <CapabilityArtwork capability={capability} size={52} />}
                      <span>{t(tile.label)}</span>
                    </span>
                  </IonButton>
                </li>
              );
            })}
          </ul>
          <div className="hm2-shortcuts-more">
            <h3>{t("Más")}</h3>
            <IonList lines="none">
              {links.map((link) => (
                <IonItem button detail={false} key={link.label} onClick={link.open}>
                  <IonIcon slot="start" icon={link.icon} aria-hidden="true" />
                  <IonLabel>{t(link.label)}</IonLabel>
                  {"count" in link && link.count > 0 && <IonBadge slot="end">{link.count}</IonBadge>}
                  <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
                </IonItem>
              ))}
            </IonList>
          </div>
        </div>
        </IonContent>
      </div>
    </IonModal>
  );
}
