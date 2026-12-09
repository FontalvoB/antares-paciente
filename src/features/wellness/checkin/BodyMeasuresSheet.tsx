import { IonButton, IonModal } from "@ionic/react";
import type { ReactNode } from "react";
import { useI18n } from "../../../i18n/I18nContext";

/**
 * AWA-199: hoja secundaria de Peso y cintura (opcionales). `IonModal` en modo
 * sheet gestiona foco, gesto de cierre y safe area; los valores viven en la
 * pantalla padre, así cerrar la hoja no pierde ni reconvierte lo escrito.
 */
export function BodyMeasuresSheet({
  open,
  onClose,
  onPresented,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onPresented?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <IonModal
      className="wc-sheet"
      isOpen={open}
      breakpoints={[0, 0.62, 1]}
      initialBreakpoint={0.62}
      aria-labelledby="wc-sheet-title"
      onDidPresent={onPresented}
      onDidDismiss={onClose}
    >
      <div className="wc-sheet-body">
        <h2 id="wc-sheet-title">{t("Peso y cintura")}</h2>
        <p>{t("Opcional. Usa las unidades de tu perfil.")}</p>
        {children}
        <IonButton expand="block" onClick={onClose}>
          {t("Listo")}
        </IonButton>
      </div>
    </IonModal>
  );
}
