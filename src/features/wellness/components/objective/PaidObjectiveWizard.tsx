import { IonButton, IonIcon, IonProgressBar } from "@ionic/react";
import { arrowBackOutline, arrowForwardOutline, callOutline } from "ionicons/icons";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useI18n } from "../../../../i18n/I18nContext";
import { NQS_QUESTIONS, OBJECTIVE_STEP, PARQ_QUESTIONS } from "../../domain";
import type { GateIssue, GateResult, ObjectiveDraft } from "../../domain";
import { loadUnitPrefs } from "../../vitals/unit-prefs";
import { GateNotice } from "./GateNotice";
import type { ObjectiveWizardProps } from "./ObjectiveWizard";
import type { WizardExtraSection, WizardExtraStep } from "./wizard-shared";
import { ActivityStep } from "./steps/ActivityStep";
import { DataStep, issueParams, readMeasurements } from "./steps/DataStep";
import { GenerateAction, GenerateStep } from "./steps/GenerateStep";
import { GoalStep } from "./steps/GoalStep";
import { NqsStep } from "./steps/NqsStep";
import { ParqStep } from "./steps/ParqStep";
import { PreferencesStep } from "./steps/PreferencesStep";
import { TermsStep, readTerms } from "./steps/TermsStep";
import { PAID_STEP_INTRO, STEP_ICONS, STEP_TONES, getLocalGate, stepTitle, useWizardFocus } from "./wizard-shared";
import "../../wellness.css";
import "./paid-wizard.css";

/**
 * Una pantalla del cuestionario de membresía. `step` es el paso del contrato
 * (OBJECTIVE_STEP) al que pertenecen sus campos; `fields` son los campos que
 * valida «Continuar» y a los que lleva «Revisar» desde la revisión.
 */
interface PaidScreen {
  key: string;
  step: number;
  fields: readonly string[];
  part?: string;
  index?: number;
}

const DATA_FIELDS = ["name", "sex", "age", "heightCm", "weightKg", "waistCm", "targetWeightKg"] as const;

/**
 * Cada cuestionario de seguridad completo en su pantalla: sus preguntas en
 * orden y, si hay algún «Sí», el aviso y la confirmación de la consulta.
 */
const safetyScreen = (step: number, field: "parq" | "nqs", count: number, confirmation: "doctorConfirmed" | "nutritionistConfirmed"): PaidScreen => ({
  key: field,
  step,
  // La longitud incorrecta del cuestionario se corrige desde la primera pregunta.
  fields: [field, ...Array.from({ length: count }, (_, index) => `${field}.${index}`), confirmation],
});

/**
 * AWA-110 · cuestionario de membresía por pantallas: cada una agrupa una
 * sección completa (tus datos, contactos, actividad, cada cuestionario de
 * seguridad). Las validaciones, el gate y el borrador son los mismos del
 * ObjectiveWizard; solo cambia cuántos campos se ven a la vez.
 */
function paidScreens(extra: readonly WizardExtraStep[]): PaidScreen[] {
  return [
    { key: "goal", step: OBJECTIVE_STEP.goal, fields: ["goal"] },
    // Tus datos en una sola pantalla, validados en el orden en que se ven.
    { key: "data", step: OBJECTIVE_STEP.data, fields: DATA_FIELDS },
    ...extra.map((item, index) => ({ key: `contacts-${item.key}`, step: CONTACTS_STEP, fields: [], part: "contacts", index })),
    // Nivel de actividad y ritmo del plan en la misma pantalla.
    { key: "activity", step: OBJECTIVE_STEP.activity, fields: ["activity", "pace"] },
    { key: "preferences", step: OBJECTIVE_STEP.preferences, fields: [] },
    safetyScreen(OBJECTIVE_STEP.parq, "parq", PARQ_QUESTIONS.length, "doctorConfirmed"),
    safetyScreen(OBJECTIVE_STEP.nqs, "nqs", NQS_QUESTIONS.length, "nutritionistConfirmed"),
    { key: "terms", step: OBJECTIVE_STEP.terms, fields: ["terms"] },
    // La revisión se parte en dos: elecciones del plan y tus datos (con «Generar»).
    { key: "review-plan", step: OBJECTIVE_STEP.generate, fields: [], part: "plan" },
    { key: "review", step: OBJECTIVE_STEP.generate, fields: [], part: "body" },
  ];
}

/** Pantallas de la sección adicional (sin paso del contrato propio). */
const CONTACTS_STEP = -1;

const extraSteps = (section: WizardExtraSection | undefined): readonly WizardExtraStep[] =>
  !section ? [] : section.steps?.length ? section.steps : [{ key: "main", content: section.content, error: section.error }];

export function PaidObjectiveWizard({ draft, onChange, gate, generating, onGenerate, onExit, unitOwner, allowedGoals, extraSection }: ObjectiveWizardProps) {
  const { t, lang } = useI18n();
  const prefs = loadUnitPrefs(unitOwner ?? (draft.email || "local"), lang);
  const headingId = useId();
  const errorId = useId();
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const extraRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [navigation, setNavigation] = useState<{ key: string; index: number; field?: string }>({
    key: "goal", index: 0,
  });
  const [error, setError] = useState<GateIssue | null>(null);
  const [dismissedGate, setDismissedGate] = useState<GateResult | null>(null);
  const [extraAttempt, setExtraAttempt] = useState(0);

  const extra = extraSteps(extraSection);
  const screens = paidScreens(extra);
  const found = screens.findIndex((item) => item.key === navigation.key);
  // Si la pantalla dejó de existir (p. ej. ya no hacen falta contactos), se queda en su posición.
  const index = found >= 0 ? found : Math.min(navigation.index, screens.length - 1);
  const screen = screens[index];
  const isReview = screen.key === "review";
  const isContacts = screen.step === CONTACTS_STEP && extraSection !== undefined;
  const extraStep = isContacts ? extra[screen.index ?? 0] : undefined;
  // La última pantalla de contactos también exige que la sección completa sea válida.
  const extraError = !extraStep ? null
    : extraStep.error ?? (screen.index === extra.length - 1 ? extraSection?.error ?? null : null);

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

  useWizardFocus({ content, heading, navigation, error, paid: true });

  // Con el teclado abierto (o zoom), el pie fijo no debe tapar el campo enfocado:
  // el navegador lo considera visible aunque quede debajo del pie.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        const footer = footerRef.current;
        if (!(active instanceof HTMLElement) || !footer || !section.contains(active) || footer.contains(active)) return;
        const scroller = section.closest<HTMLElement>(".screen-scroll");
        const control = active.closest<HTMLElement>("ion-input, ion-select, ion-checkbox, button, fieldset") ?? active;
        const box = control.getBoundingClientRect();
        const covered = box.bottom + 8 - footer.getBoundingClientRect().top;
        if (scroller && covered > 0) scroller.scrollBy({ top: covered });
      });
    };
    section.addEventListener("focusin", reveal);
    window.visualViewport?.addEventListener("resize", reveal);
    return () => {
      cancelAnimationFrame(frame);
      section.removeEventListener("focusin", reveal);
      window.visualViewport?.removeEventListener("resize", reveal);
    };
  }, []);

  // Solo al intentar continuar: corregir un campo no debe mover el foco a otro.
  const extraFocus = useRef<string | undefined>(undefined);
  extraFocus.current = extraStep?.focus;
  useEffect(() => {
    if (!extraAttempt) return;
    // El control del error (p. ej. el celular); si no hay, el primer campo.
    const target = extraFocus.current ? document.getElementById(extraFocus.current) : null;
    const control = target && extraRef.current?.contains(target) ? target : extraRef.current?.querySelector("ion-input");
    if (control && "setFocus" in control && typeof control.setFocus === "function") void control.setFocus();
    else if (control?.tagName === "ION-SELECT") (control.shadowRoot?.querySelector("button") ?? control).focus();
    else extraRef.current?.querySelector<HTMLElement>("button, [tabindex]")?.focus();
  }, [extraAttempt]);

  const goToScreen = (target: number, field?: string) => {
    const next = screens[target];
    if (generating || !next) return;
    setError(null);
    setExtraAttempt(0);
    setNavigation({ key: next.key, index: target, field });
  };
  /** «Revisar» desde la revisión o el aviso de IMC: la pantalla que contiene ese campo. */
  const goToField = (step: number, field?: string) => {
    const withField = field === undefined ? -1
      : screens.findIndex((item) => item.step === step && item.fields.includes(field));
    const target = withField >= 0 ? withField : screens.findIndex((item) => item.step === step);
    if (target >= 0) goToScreen(target, field);
  };

  const changeDraft = (patch: Partial<ObjectiveDraft>) => {
    // A generation response describes the draft that was submitted.
    setDismissedGate(gate);
    onChange(patch);
  };

  const goForward = () => {
    // Ionic puede actualizar el control antes de entregar su evento a React.
    const patch = screen.step === OBJECTIVE_STEP.data && content.current
      ? readMeasurements(content.current, draft, prefs)
      : {};
    const terms = content.current?.querySelector<HTMLIonCheckboxElement>('ion-checkbox[data-wl-field="terms"]');
    if (terms && typeof terms.checked === "boolean") {
      const acceptance = readTerms(terms.checked, draft.terms);
      if (acceptance !== draft.terms) patch.terms = acceptance;
    }
    if (Object.keys(patch).length) changeDraft(patch);
    // Primer problema de esta pantalla, en el orden de sus campos. El aviso de
    // IMC se muestra junto a las medidas y bloquea en la revisión.
    const nextDraft = { ...draft, ...patch };
    const issue = getLocalGate(nextDraft).issues
      .filter((item) => item.step === screen.step && item.code !== "bmi" && screen.fields.includes(item.field ?? ""))
      .sort((a, b) => screen.fields.indexOf(a.field ?? "") - screen.fields.indexOf(b.field ?? ""))[0];
    if (issue) {
      setError({ ...issue });
      return;
    }
    if (extraError) {
      setError(null);
      setExtraAttempt((value) => value + 1);
      return;
    }
    const next = screens[index + 1];
    if (!next || generating) return;
    setError(null);
    setExtraAttempt(0);
    setNavigation({ key: next.key, index: index + 1 });
  };

  const atStart = index === 0;
  const visibleError = error && localGate.issues.find(
    (issue) => issue.field === error.field && issue.step === error.step,
  );
  const bmiIssue = screen.key === "data"
    ? localGate.issues.find((issue) => issue.code === "bmi")
    : undefined;
  const current = index + 1;
  const total = screens.length;
  const count = t("Paso {current} de {total}", { current: String(current), total: String(total) });
  const stepProps = { draft, onChange: changeDraft, invalidField: visibleError?.field, errorId };

  const title = isContacts ? t(extraSection.title) : t(stepTitle(screen.step));
  const intro = isContacts ? extraSection.intro && t(extraSection.intro) : t(PAID_STEP_INTRO[screen.step]);
  const icon = isContacts ? callOutline : STEP_ICONS[screen.step];

  let body: ReactNode;
  switch (screen.step) {
    case OBJECTIVE_STEP.goal:
      body = <GoalStep {...stepProps} allowedGoals={allowedGoals} />;
      break;
    case OBJECTIVE_STEP.data:
      body = (
        <>
          <DataStep {...stepProps} prefs={prefs} compactAgeNote />
          {bmiIssue && (
            <GateNotice gate={{ ok: false, issues: [bmiIssue] }} onGoToStep={(target) => goToField(target, bmiIssue.field)} prefs={prefs} />
          )}
        </>
      );
      break;
    case OBJECTIVE_STEP.activity:
      body = <ActivityStep {...stepProps} />;
      break;
    case OBJECTIVE_STEP.preferences:
      body = <PreferencesStep {...stepProps} />;
      break;
    case OBJECTIVE_STEP.parq:
    case OBJECTIVE_STEP.nqs: {
      const Questions = screen.step === OBJECTIVE_STEP.parq ? ParqStep : NqsStep;
      body = <Questions {...stepProps} showAnswerCount />;
      break;
    }
    case OBJECTIVE_STEP.terms:
      body = <TermsStep {...stepProps} />;
      break;
    case OBJECTIVE_STEP.generate:
      body = (
        <>
          {isReview && <GateNotice
            prefs={prefs}
            gate={finalGate}
            onGoToStep={(target) => goToField(target, finalGate.issues.find((issue) => issue.step === target)?.field)}
          />}
          <GenerateStep draft={draft} generating={generating} blocked={!finalGate.ok} onGenerate={onGenerate} hideAction prefs={prefs} part={screen.part as "plan" | "body"} />
        </>
      );
      break;
    default:
      body = extraStep && (
        <div ref={extraRef} className="wl-paid-extra" key={extraStep.key}>
          {extraStep.content}
        </div>
      );
  }

  return (
    <section
      ref={sectionRef}
      className="wl-wizard wl-wizard--paid wl-wizard--stepped"
      data-tone={isContacts ? "teal" : STEP_TONES[screen.step]}
      data-screen={screen.key}
      aria-labelledby={headingId}
    >
      <div
        className="wl-paid-progress"
        role="progressbar"
        aria-label={t("Progreso del objetivo")}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={count}
      >
        <span className="wl-step-count" aria-hidden="true">{count}</span>
        <IonProgressBar value={current / total} aria-hidden="true" />
      </div>
      <div className="wl-paid-heading">
        <span className="wl-step-icon"><IonIcon icon={icon} aria-hidden="true" /></span>
        <h1 ref={heading} id={headingId} className="wl-title" tabIndex={-1}>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>

      {visibleError && (
        <p id={errorId} className="wl-note wl-note-danger" role="alert">
          {t(visibleError.messageKey, issueParams(visibleError, lang, prefs))}
        </p>
      )}

      {/* Encima del formulario, como los demás errores: no queda tapado por el pie fijo. */}
      {extraAttempt > 0 && extraError && (
        <p className="wl-note wl-note-danger" role="alert">{t(extraError)}</p>
      )}

      <div ref={content} className="wl-content">{body}</div>

      <div ref={footerRef} className="wl-footer">
        {(!atStart || onExit) && (
          <IonButton
            type="button"
            fill="clear"
            className="wl-back"
            disabled={generating}
            onClick={atStart ? onExit : () => goToScreen(index - 1)}
          >
            <IonIcon slot="start" icon={arrowBackOutline} aria-hidden="true" />
            <span className="wl-back-label">{t("Volver")}</span>
          </IonButton>
        )}
        {isReview ? (
          <GenerateAction paid generating={generating} blocked={!finalGate.ok} onGenerate={onGenerate} />
        ) : (
          <IonButton type="button" className="cta-pill" onClick={goForward}>
            {t("Continuar")}
            <IonIcon slot="end" icon={arrowForwardOutline} aria-hidden="true" />
          </IonButton>
        )}
      </div>
    </section>
  );
}
