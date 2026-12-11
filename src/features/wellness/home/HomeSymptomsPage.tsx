import { useQueryClient } from "@tanstack/react-query";
import { ScreenState } from "../../../components/shell/ScreenState";
import { useApp } from "../../../context/AppContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { useI18n } from "../../../i18n/I18nContext";
import { HomeActionPage } from "./HomeActionPage";
import { HomeSymptomsReport, SymptomsSosRow } from "./HomeSymptomsReport";

function HomeSymptomsBody({ owner, onDone, onPanic }: {
  owner: string; onDone: () => void; onPanic: () => void;
}) {
  const cache = useQueryClient();
  const medications = useDailyMedications();
  const treatments = medications.data?.treatments.filter(({ status }) => status === "active") ?? [];
  return (
    <HomeSymptomsReport owner={owner} treatments={treatments} onClose={onDone} onPanic={onPanic}
      onSaved={() => cache.invalidateQueries({ queryKey: ["medications", "effects", owner] })} />
  );
}

/**
 * Registrar síntomas (Inicio ▸ Para ahora) como vista completa. Comprueba por
 * su cuenta el permiso del módulo de medicamentos: sin él solo muestra la
 * indicación de usar SOS, como la hoja original.
 */
export function HomeSymptomsPage() {
  const { t } = useI18n();
  const { goBack, openPanic } = useApp();
  const { canManage, owner, isLoading } = useMedicationCapabilities();
  const reportOwner = canManage ? owner : null;
  return (
    <HomeActionPage kind="symptoms" title={t("Registrar síntomas")}>
      {isLoading ? (
        <ScreenState kind="loading" rows={3} />
      ) : reportOwner ? (
        <HomeSymptomsBody key={reportOwner} owner={reportOwner} onDone={goBack} onPanic={openPanic} />
      ) : (
        <div className="hs-form">
          <p className="hs-intro">{t("Tu equipo de salud verá este reporte.")}</p>
          <SymptomsSosRow onPanic={openPanic} />
        </div>
      )}
    </HomeActionPage>
  );
}
