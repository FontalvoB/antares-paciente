import { IonButton, IonIcon } from "@ionic/react";
import { arrowBackOutline, arrowForwardOutline } from "ionicons/icons";
import { useId, useRef, useState } from "react";
import { useI18n } from "../../../../i18n/I18nContext";
import { OBJECTIVE_STEP } from "../../domain";
import type { GateIssue, GateResult, ObjectiveDraft, WellnessGoal } from "../../domain";
import { loadUnitPrefs } from "../../vitals/unit-prefs";
import { GateNotice } from "./GateNotice";
import { PaidObjectiveWizard } from "./PaidObjectiveWizard";
import { ActivityStep } from "./steps/ActivityStep";
import { DataStep, issueParams, readMeasurements } from "./steps/DataStep";
import { GenerateStep } from "./steps/GenerateStep";
import { GoalStep } from "./steps/GoalStep";
import { NqsStep } from "./steps/NqsStep";
import { ParqStep } from "./steps/ParqStep";
import { PreferencesStep } from "./steps/PreferencesStep";
import { TermsStep, readTerms } from "./steps/TermsStep";
import { STEP_ICONS, STEP_TONES, TOTAL_STEPS, getLocalGate, stepTitle, useWizardFocus } from "./wizard-shared";
import type { WizardExtraSection } from "./wizard-shared";
import "../../wellness.css";

export type { WizardExtraSection } from "./wizard-shared";

export interface ObjectiveWizardProps {
  draft: ObjectiveDraft;
  onChange: (patch: Partial<ObjectiveDraft>) => void;
  gate: GateResult | null;
  generating: boolean;
  onGenerate: () => void;
  onExit?: () => void;
  /** Propietario de las preferencias de unidades; por defecto el email del draft. */
  unitOwner?: string;
  allowedGoals?: readonly WellnessGoal[];
  /**
   * "paid": cuestionario de membresía, una pregunta o grupo corto por pantalla
   * (ver PaidObjectiveWizard). Sin valor: los 8 pasos del contrato.
   */
  presentation?: "paid";
  /** Solo con presentation="paid": pantalla propia tras los datos. */
  extraSection?: WizardExtraSection;
}

export function ObjectiveWizard(props: ObjectiveWizardProps) {
  return props.presentation === "paid"
    ? <PaidObjectiveWizard {...props} />
    : <StepObjectiveWizard {...props} />;
}

function StepObjectiveWizard({ draft, onChange, gate, generating, onGenerate, onExit, unitOwner, allowedGoals }: ObjectiveWizardProps) {
  const { t, lang } = useI18n();
  const prefs = loadUnitPrefs(unitOwner ?? (draft.email || "local"), lang);
  const headingId = useId();
  const errorId = useId();
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [navigation, setNavigation] = useState<{ step: number; field?: string }>({
    step: OBJECTIVE_STEP.goal,
  });
  const [error, setError] = useState<GateIssue | null>(null);
  const [dismissedGate, setDismissedGate] = useState<GateResult | null>(null);
  const { step } = navigation;
  const localGate = getLocalGate(draft);
  const reportedGate = gate && !gate.ok && gate !== dismissedGate ? gate : null;
  const finalGate = reportedGate
    ? {
        ...reportedGate,
        issues: [
          ...reportedGate.issues,
          ...localGate.issues.filter((issue) => !reportedGate.issues.some(
            (item) => item.step === issue.step && item.field === issue.field && item.messageKey === issue.messageKey,
          )),
        ],
      }
    : localGate;

  useWizardFocus({ content, heading, navigation, error, paid: false });

  const goToStep = (nextStep: number, field?: string) => {
    if (generating || !Number.isInteger(nextStep) || nextStep < 0 || nextStep > OBJECTIVE_STEP.generate) return;
    setError(null);
    setNavigation({ step: nextStep, field });
  };

  const changeDraft = (patch: Partial<ObjectiveDraft>) => {
    // A generation response describes the draft that was submitted.
    setDismissedGate(gate);
    onChange(patch);
  };

  const goForward = () => {
    // Ionic puede actualizar el control antes de entregar su evento a React.
    const patch = step === OBJECTIVE_STEP.data && content.current
      ? readMeasurements(content.current, draft, prefs)
      : {};
    const terms = content.current?.querySelector<HTMLIonCheckboxElement>('ion-checkbox[data-wl-field="terms"]');
    if (terms && typeof terms.checked === "boolean") {
      const acceptance = readTerms(terms.checked, draft.terms);
      if (acceptance !== draft.terms) patch.terms = acceptance;
    }
    if (Object.keys(patch).length) changeDraft(patch);
    const issue = getLocalGate({ ...draft, ...patch }).issues.find((item) => item.step === step);
    if (issue) {
      setError({ ...issue });
      return;
    }
    goToStep(step + 1);
  };
  const goBack = () => goToStep(step - 1);
  const atStart = step === OBJECTIVE_STEP.goal;

  const visibleError = error && localGate.issues.find(
    (issue) => issue.field === error.field && issue.step === error.step,
  );
  const bmiIssue = step === OBJECTIVE_STEP.data
    ? localGate.issues.find((issue) => issue.code === "bmi")
    : undefined;
  const current = step + 1;
  const count = t("Paso {current} de {total}", {
    current: String(current),
    total: String(TOTAL_STEPS),
  });
  const stepProps = { draft, onChange: changeDraft, invalidField: visibleError?.field, errorId };

  return (
    <section className="wl-wizard" data-tone={STEP_TONES[step]} aria-labelledby={headingId}>
      <div className="wl-step-head">
        <span className="wl-step-icon"><IonIcon icon={STEP_ICONS[step]} aria-hidden="true" /></span>
        <div>
          <span className="wl-step-count" aria-hidden="true">{count}</span>
          <h2 ref={heading} id={headingId} className="wl-title" tabIndex={-1}>{t(stepTitle(step))}</h2>
        </div>
      </div>
      <div
        className="wl-progress"
        role="progressbar"
        aria-label={t("Progreso del objetivo")}
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={current}
        aria-valuetext={count}
      >
        <i style={{ width: `${(current / TOTAL_STEPS) * 100}%` }} />
      </div>

      {visibleError && (
        <p id={errorId} className="wl-note wl-note-danger" role="alert">
          {t(visibleError.messageKey, issueParams(visibleError, lang, prefs))}
        </p>
      )}

      <div ref={content} className="wl-content">
        {step === OBJECTIVE_STEP.goal && <GoalStep {...stepProps} allowedGoals={allowedGoals} />}
        {step === OBJECTIVE_STEP.data && <DataStep {...stepProps} prefs={prefs} />}
        {step === OBJECTIVE_STEP.activity && <ActivityStep {...stepProps} />}
        {step === OBJECTIVE_STEP.preferences && <PreferencesStep {...stepProps} />}
        {step === OBJECTIVE_STEP.parq && <ParqStep {...stepProps} />}
        {step === OBJECTIVE_STEP.nqs && <NqsStep {...stepProps} />}
        {step === OBJECTIVE_STEP.terms && <TermsStep {...stepProps} />}
        {step === OBJECTIVE_STEP.generate && (
          <>
            <GateNotice
              prefs={prefs}
              gate={finalGate}
              onGoToStep={(target) => {
                const field = finalGate.issues.find((issue) => issue.step === target)?.field;
                goToStep(target, field);
              }}
            />
            <GenerateStep draft={draft} generating={generating} blocked={!finalGate.ok} onGenerate={onGenerate} prefs={prefs} />
          </>
        )}
      </div>
      {bmiIssue && (
        <GateNotice gate={{ ok: false, issues: [bmiIssue] }} onGoToStep={(target) => goToStep(target, bmiIssue.field)} prefs={prefs} />
      )}

      <div className="wl-footer">
        {(!atStart || onExit) && (
          <IonButton
            type="button"
            fill="clear"
            style={{ minHeight: 48, "--color": "var(--teal-d)", "--background-focused": "var(--teal-l)" }}
            disabled={generating}
            onClick={atStart ? onExit : goBack}
          >
            <IonIcon slot="start" icon={arrowBackOutline} aria-hidden="true" />
            {t("Volver")}
          </IonButton>
        )}
        {step !== OBJECTIVE_STEP.generate && (
          <IonButton type="button" className="cta-pill" onClick={goForward}>
            {t("Continuar")}
            <IonIcon slot="end" icon={arrowForwardOutline} aria-hidden="true" />
          </IonButton>
        )}
      </div>
    </section>
  );
}
