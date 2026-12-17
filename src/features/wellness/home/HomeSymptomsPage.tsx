import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IonIcon, IonSegment, IonSegmentButton } from "@ionic/react";
import { createOutline, peopleOutline, statsChartOutline } from "ionicons/icons";
import { ScreenState } from "../../../components/shell/ScreenState";
import { useApp } from "../../../context/AppContext";
import { useDailyMedications } from "../../../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { useI18n } from "../../../i18n/I18nContext";
import { useEffectInsights, useInvalidateMedicationInsights } from "../../../hooks/useMedicationInsights";
import { HomeActionPage } from "./HomeActionPage";
import { HomeSymptomsReport, SymptomsSosRow } from "./HomeSymptomsReport";
import { SymptomReports } from "./SymptomInsights";

/** AWA-237: registrar arriba y leer después, cada uno en su pestaña. */
type SymptomTab = "register" | "reports";
const SYMPTOM_TABS = [
  { value: "register", label: "Registrar", icon: createOutline },
  { value: "reports", label: "Reportes", icon: statsChartOutline },
] as const satisfies readonly { value: SymptomTab; label: string; icon: string }[];

function SymptomTabs({ tab, onChange }: { tab: SymptomTab; onChange: (tab: SymptomTab) => void }) {
  const { t } = useI18n();
  return (
    <IonSegment className="hs-tabs" value={tab} scrollable aria-label={t("Secciones de síntomas")}
      onIonChange={(event) => {
        const next = SYMPTOM_TABS.find((item) => item.value === event.detail.value);
        if (next) onChange(next.value);
      }}>
      {SYMPTOM_TABS.map((item) => (
        <IonSegmentButton key={item.value} value={item.value} layout="icon-start">
          <IonIcon icon={item.icon} aria-hidden="true" />
          <span>{t(item.label)}</span>
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}

function HomeSymptomsBody({ owner, tab, onTab, onDone }: {
  owner: string; tab: SymptomTab; onTab: (tab: SymptomTab) => void; onDone: () => void;
}) {
  const cache = useQueryClient();
  const medications = useDailyMedications();
  const treatments = medications.data?.treatments.filter(({ status }) => status === "active") ?? [];
  const insights = useEffectInsights(owner);
  const refreshInsights = useInvalidateMedicationInsights();
  return (
    <>
      {/* El formulario queda montado (oculto) al ir a Reportes: lo escrito no se pierde. */}
      <div className="hs-panel" hidden={tab !== "register"}>
        <HomeSymptomsReport owner={owner} treatments={treatments} known={insights.data?.knownSymptoms} onClose={onDone}
          onSeeReports={() => onTab("reports")}
          onSaved={() => {
            // El resumen se refresca en segundo plano: la confirmación del reporte no espera a la red.
            void refreshInsights(owner);
            return cache.invalidateQueries({ queryKey: ["medications", "effects", owner] });
          }} />
      </div>
      {tab === "reports" && (
        <div className="hs-panel">
          <SymptomReports state={insights} onRegister={() => onTab("register")} />
        </div>
      )}
    </>
  );
}

/**
 * Síntomas (Inicio ▸ Para ahora) como vista completa, con dos pestañas fijas
 * bajo el título: Registrar y Reportes. Comprueba por su cuenta el permiso del
 * módulo de medicamentos: sin él solo muestra la indicación de usar SOS.
 */
export function HomeSymptomsPage() {
  const { t } = useI18n();
  const { goBack } = useApp();
  const { canManage, owner, isLoading } = useMedicationCapabilities();
  const reportOwner = canManage ? owner : null;
  const [tab, setTabState] = useState<SymptomTab>("register");
  const scroll = useRef<HTMLDivElement>(null);
  const setTab = (next: SymptomTab) => {
    setTabState(next);
    // Cada pestaña se lee desde su inicio, no a media página.
    if (scroll.current) scroll.current.scrollTop = 0;
  };
  return (
    <HomeActionPage kind="symptoms" title={t("Síntomas")} scrollRef={scroll}
      toolbar={reportOwner && !isLoading ? <SymptomTabs tab={tab} onChange={setTab} /> : undefined}>
      {isLoading ? (
        <ScreenState kind="loading" rows={3} />
      ) : reportOwner ? (
        <HomeSymptomsBody key={reportOwner} owner={reportOwner} tab={tab} onTab={setTab} onDone={goBack} />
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
