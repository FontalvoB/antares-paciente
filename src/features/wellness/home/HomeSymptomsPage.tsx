import { useQueryClient } from "@tanstack/react-query";
import { IonIcon } from "@ionic/react";
import { peopleOutline } from "ionicons/icons";
import { ScreenState } from "../../../components/shell/ScreenState";
import { useApp } from "../../../context/AppContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { useI18n } from "../../../i18n/I18nContext";
import { useEffectInsights, useInvalidateMedicationInsights } from "../../../hooks/useMedicationInsights";
import { HomeActionPage } from "./HomeActionPage";
import { HomeSymptomsReport, SymptomsSosRow } from "./HomeSymptomsReport";
import { SymptomHistory, SymptomOverview } from "./SymptomInsights";

function HomeSymptomsBody({ owner, onDone }: {
  owner: string; onDone: () => void;
}) {
  const cache = useQueryClient();
  const medications = useDailyMedications();
  const treatments = medications.data?.treatments.filter(({ status }) => status === "active") ?? [];
  const insights = useEffectInsights(owner);
  const refreshInsights = useInvalidateMedicationInsights();
  return (
    <div className="ins-stack">
      <SymptomOverview state={insights} />
      <HomeSymptomsReport owner={owner} treatments={treatments} known={insights.data?.knownSymptoms} onClose={onDone}
        onSaved={() => {
          // El resumen se refresca en segundo plano: la confirmación del reporte no espera a la red.
          void refreshInsights(owner);
          return cache.invalidateQueries({ queryKey: ["medications", "effects", owner] });
        }} />
      <SymptomHistory state={insights} />
    </div>
  );
}

/**
 * Registrar síntomas (Inicio ▸ Para ahora) como vista completa. Comprueba por
 * su cuenta el permiso del módulo de medicamentos: sin él solo muestra la
 * indicación de usar SOS, como la hoja original.
 */
export function HomeSymptomsPage() {
  const { t } = useI18n();
  const { goBack } = useApp();
  const { canManage, owner, isLoading } = useMedicationCapabilities();
  const reportOwner = canManage ? owner : null;
  return (
    <HomeActionPage kind="symptoms" title={t("Registrar síntomas")}>
      {isLoading ? (
        <ScreenState kind="loading" rows={3} />
      ) : reportOwner ? (
        <HomeSymptomsBody key={reportOwner} owner={reportOwner} onDone={goBack} />
      ) : (
        <div className="hs-form">
          <p className="hs-team">
            <IonIcon icon={peopleOutline} aria-hidden="true" />
            <span>{t("Tu equipo de salud verá este reporte.")}</span>
          </p>
          <SymptomsSosRow />
        </div>
      )}
    </HomeActionPage>
  );
}
