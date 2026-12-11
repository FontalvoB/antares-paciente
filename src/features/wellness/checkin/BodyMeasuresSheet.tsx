import { IonButton, IonContent, IonIcon, IonModal } from "@ionic/react";
import { resizeOutline } from "ionicons/icons";
import type { ReactNode } from "react";
import { useI18n } from "../../../i18n/I18nContext";

/**
 * AWA-199: hoja secundaria de Peso y cintura (opcionales). `IonModal` en modo
 * sheet gestiona foco, gesto de cierre y safe area; los valores viven en la
 * pantalla padre, así cerrar la hoja no pierde ni reconvierte lo escrito.
 */
export function BodyMeasuresSheet({
  open,
  reducedMotion,
  onClose,
  onPresented,
  children,
}: {
  open: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onPresented?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <IonModal
      className="wc-sheet"
      isOpen={open}
      breakpoints={[0, 1]}
      initialBreakpoint={1}
      handle={false}
      animated={!reducedMotion}
      aria-label={t("Peso y cintura")}
      onDidPresent={onPresented}
      onDidDismiss={onClose}
    >
      <IonContent className="wc-sheet-content">
        <div className="wc-sheet-body">
          <header>
            <IonIcon icon={resizeOutline} aria-hidden="true" />
            <h2>{t("Peso y cintura")}</h2>
            <p>{t("Opcional. Usa las unidades de tu perfil.")}</p>
          </header>
          {children}
          <IonButton expand="block" className="wc-submit" onClick={onClose}>
            {t("Listo")}
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
