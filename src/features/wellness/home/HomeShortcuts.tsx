import { PatientSheet } from "../../../components/shell/PatientSheet";
import { IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList } from "@ionic/react";
import { chevronForward, flagOutline, lockClosedOutline, clipboardOutline, notificationsOutline } from "ionicons/icons";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import tasksArt from "../../../assets/explore/cuestionarios.webp";
import vitalsArt from "../../../assets/explore/vitals.webp";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import { CAPABILITIES, type CapabilityId } from "../explore/capabilities";
import { CapabilityArtwork } from "../explore/ExploreSheet";
import type { VitaSuggestion } from "../vita/vita-suggestions";

const SHORTCUTS = [
  { id: "nutrition", label: "Nutrición" },
  { id: "exercise", label: "Ejercicio" },
  { id: "protocol", label: "Hidratación", action: "hydration" },
  { id: "vitals", label: "Signos vitales", art: vitalsArt },
  { id: "close-day", label: "Cierre del día" },
  { id: "protocol", label: "Hoy te queda", art: tasksArt, action: "remaining" },
] as const satisfies readonly { id: CapabilityId; label: string; art?: string; action?: "hydration" | "remaining" }[];

export function HomeShortcuts({
  open, onClose, onDidDismiss, onNavigate, onHydration, onRemaining, onTests, onAskVita, suggestion,
}: {
  open: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
  onNavigate: (screen: Screen) => void;
  onHydration: () => void;
  onRemaining: () => void;
  onTests: () => void;
  onAskVita: () => void;
  suggestion: VitaSuggestion | null;
}) {
  const { t } = useI18n();
  const links = [
    { label: "Mi objetivo", icon: flagOutline, open: () => onNavigate("wellness-goal") },
    { label: "Evaluaciones de bienestar", icon: clipboardOutline, open: onTests },
    { label: "Notificaciones", icon: notificationsOutline, open: () => onNavigate("wellness-notifications") },
    { label: "Privacidad y datos", icon: lockClosedOutline, open: () => onNavigate("wellness-privacy") },
  ] as const;

  return (
    <PatientSheet className="hm2-shortcuts" heading={t("Accesos")} headingId="hm2-shortcuts-title"
      isOpen={open} onRequestClose={onClose} onDidDismiss={onDidDismiss}>
      <IonContent className="hm2-shortcuts-content">
        <div className="hm2-shortcuts-panel">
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
                  <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
                </IonItem>
              ))}
            </IonList>
          </div>
        </div>
      </IonContent>
    </PatientSheet>
  );
}
