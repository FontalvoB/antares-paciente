import type { ComponentProps, ReactNode } from "react";
import { IonButton, IonIcon, IonModal } from "@ionic/react";
import { close } from "ionicons/icons";
import { useI18n } from "../../i18n/I18nContext";
import "./patient-sheet.css";

const stops = [0, 1];

type PatientSheetProps = ComponentProps<typeof IonModal> & {
  heading: ReactNode;
  headingId: string;
  onRequestClose: () => void;
};

/** Ionic gestiona el gesto, el foco y el cierre por fondo. La cabecera
 * permanece accesible mientras el IonContent de cada flujo se desplaza. */
export function PatientSheet({
  heading, headingId, className, onRequestClose, children, ...modal
}: PatientSheetProps) {
  const { t } = useI18n();
  return (
    <IonModal {...modal} className={`${className ?? ""} patient-sheet`}
      aria-labelledby={headingId} breakpoints={stops} initialBreakpoint={1} handle>
      <header className="patient-sheet-head">
        <h2 id={headingId}>{heading}</h2>
        <IonButton fill="clear" className="patient-sheet-close" aria-label={t("Cerrar")} onClick={onRequestClose}>
          <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
        </IonButton>
      </header>
      {children}
    </IonModal>
  );
}
