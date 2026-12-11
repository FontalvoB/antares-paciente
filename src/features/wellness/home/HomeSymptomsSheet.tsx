import { IonButton } from "@ionic/react";
import { useQueryClient } from "@tanstack/react-query";
import { SymptomReportForm } from "../../../components/medications/PatientMedicationEffects";
import { useApp } from "../../../context/AppContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { HomeActionSheet, type HomeActionSheetState } from "./HomeActionSheet";

const PRESETS = ["Mareo", "Fatiga", "Náuseas", "Dolor de cabeza", "Hambre", "Insomnio"] as const;

function HomeSymptomsReport({ owner, onClose }: { owner: string; onClose: () => void }) {
  const { t } = useI18n();
  const { showToast } = useApp();
  const cache = useQueryClient();
  const medications = useDailyMedications();
  const treatments = medications.data?.treatments.filter(({ status }) => status === "active") ?? [];
  return (
    <SymptomReportForm owner={owner} treatments={treatments} presets={PRESETS}
      onSaved={async () => {
        await cache.invalidateQueries({ queryKey: ["medications", "effects", owner] });
        if (sessionUserId(getAccessToken()) !== owner) return;
        onClose();
        showToast(t("Reporte guardado"), "ok");
      }} />
  );
}

export function HomeSymptomsSheet({ owner, onPanic, ...sheet }: HomeActionSheetState & {
  owner: string | null;
  onPanic: () => void;
}) {
  const { t } = useI18n();
  return (
    <HomeActionSheet kind="symptoms" title={t("Registrar síntomas")} {...sheet}>
      <p className="hm2-sheet-note">{t("Tu equipo de salud verá este reporte.")}</p>
      <div className="hm2-symptoms-sos">
        <p className="hm2-sheet-note">{t("Si es una urgencia, usa SOS.")}</p>
        <IonButton fill="clear" className="hm2-link-button" onClick={onPanic}>{t("Abrir SOS")}</IonButton>
      </div>
      {sheet.open && owner && <HomeSymptomsReport key={owner} owner={owner} onClose={sheet.onClose} />}
    </HomeActionSheet>
  );
}
