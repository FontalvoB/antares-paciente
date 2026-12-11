import type { ReactNode } from "react";
import { IonButton, IonContent, IonIcon, IonModal } from "@ionic/react";
import { close } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";

export type HomeActionSheetState = {
  open: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
};

export function HomeActionSheet({ open, onClose, onDidDismiss, kind, title, children }: HomeActionSheetState & {
  kind: "symptoms" | "emergency" | "weight" | "compass";
  title?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const headingId = `hm2-${kind}-title`;
  return (
    <IonModal className={`hm2-sheet hm2-${kind}-sheet`} isOpen={open} breakpoints={[0, 1]}
      initialBreakpoint={1} handle aria-label={kind === "compass" ? title : undefined}
      aria-labelledby={headingId} onDidDismiss={onDidDismiss}>
      <IonContent className="hm2-sheet-content">
        <div className="hm2-remaining-panel">
          <header className="hm2-remaining-header">
            {title && <h2 id={headingId}>{title}</h2>}
            <IonButton fill="clear" className="hm2-remaining-close" onClick={onClose} aria-label={t("Cerrar")}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
          </header>
          {children}
        </div>
      </IonContent>
    </IonModal>
  );
}
