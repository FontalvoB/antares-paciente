import { EmergencyContactSection } from "../../../components/EmergencyContactSection";
import { useI18n } from "../../../i18n/I18nContext";
import { HomeActionSheet, type HomeActionSheetState } from "./HomeActionSheet";

export function HomeEmergencyContactSheet(props: HomeActionSheetState) {
  const { t } = useI18n();
  return (
    <HomeActionSheet kind="emergency" {...props}>
      <p className="hm2-sheet-note">{t("Esta persona recibe tu alerta SOS por llamada, SMS y correo.")}</p>
      <EmergencyContactSection prefix="hm2-emg" headingId="hm2-emergency-title" onSaved={props.onClose} />
    </HomeActionSheet>
  );
}
