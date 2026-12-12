import { IonButton, IonIcon } from "@ionic/react";
import { medkit } from "ionicons/icons";
import { useContext } from "react";
import { SosAccessEnabled } from "./patient-footer";
import { useApp } from "../context/AppContext";
import { isSosAvailable } from "../features/wellness/sos/sos-store";
import { useT } from "../i18n/I18nContext";
import "../features/wellness/sos/wellness-sos.css";

/** Solo el panel de emergencia sale del marco de navegación. */
export function SosQuickAccess() {
  const { flow, user, openPanic } = useApp();
  const t = useT();
  const enabled = useContext(SosAccessEnabled);
  if (!enabled || !isSosAvailable({ flow, user })) return null;
  return (
    <IonButton type="button" fill="clear" className="dock-sos" data-sos-access
      onClick={openPanic} aria-label={t("Abrir SOS de emergencia")}>
      <span className="sos-quick-access-content">
        <IonIcon icon={medkit} aria-hidden="true" />
        <span>SOS</span>
      </span>
    </IonButton>
  );
}
