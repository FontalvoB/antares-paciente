import { IonButton, IonIcon, IonProgressBar } from "@ionic/react";
import { arrowBackOutline, arrowForwardOutline, clipboardOutline, compassOutline, fitnessOutline, heartOutline, leafOutline, personOutline, restaurantOutline, shieldCheckmarkOutline } from "ionicons/icons";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useI18n } from "../../../../i18n/I18nContext";
import { OBJECTIVE_STEP, evaluateGate } from "../../domain";
import type { GateIssue, GateResult, ObjectiveDraft, WellnessGoal } from "../../domain";
import { loadUnitPrefs } from "../../vitals/unit-prefs";
import { GateNotice } from "./GateNotice";
import { ActivityStep } from "./steps/ActivityStep";
import { DataStep, dataIssues, issueParams, readMeasurements } from "./steps/DataStep";
import { GenerateAction, GenerateStep } from "./steps/GenerateStep";
import { GoalStep } from "./steps/GoalStep";
import { NqsStep } from "./steps/NqsStep";
import { ParqStep } from "./steps/ParqStep";
import { PreferencesStep } from "./steps/PreferencesStep";
import { TermsStep, currentAcceptance, readTerms } from "./steps/TermsStep";
import "../../wellness.css";

const STEP_TITLES = {
  [OBJECTIVE_STEP.goal]: "Tu objetivo",
  [OBJECTIVE_STEP.data]: "Tus datos",
  [OBJECTIVE_STEP.activity]: "Actividad y ritmo",
  [OBJECTIVE_STEP.preferences]: "Preferencias de alimentación",
  [OBJECTIVE_STEP.parq]: "Seguridad del ejercicio",
  [OBJECTIVE_STEP.nqs]: "Seguridad de la nutrición",
  [OBJECTIVE_STEP.terms]: "Términos y aviso de bienestar",
  [OBJECTIVE_STEP.generate]: "Revisa tus elecciones",
} as const;

const TOTAL_STEPS = OBJECTIVE_STEP.generate + 1;
const STEP_ICONS = [compassOutline, personOutline, fitnessOutline, leafOutline,
  heartOutline, restaurantOutline, shieldCheckmarkOutline, clipboardOutline];
const STEP_TONES = ["teal", "blue", "violet", "green", "violet", "green", "amber", "blue"];
const PAID_STEP_INTRO = [
  "Empieza por la meta que quieres trabajar con tu plan de bienestar.",
  "Usamos tus medidas para ajustar el plan a tu punto de partida.",
  "Tu actividad habitual nos ayuda a elegir un punto de partida.",
  "Puedes marcar varias preferencias o continuar sin elegir ninguna.",
  "Estas preguntas ayudan a saber si necesitas orientación antes de hacer ejercicio.",
  "Estas preguntas ayudan a saber si necesitas orientación antes de cambiar tu alimentación.",
  "Revisa el aviso y confirma si estás de acuerdo antes de continuar.",
  "Comprueba los datos que usaremos para preparar tus planes.",
] as const;

/**
 * AWA-110: la membresía agrupa los 8 pasos del contrato en dos pantallas de
 * datos y una de revisión. Cada paso conserva sus preguntas, su validación y su
 * índice (OBJECTIVE_STEP), que siguen usando el gate y GateNotice.
 */
const PAID_PAGES = [
  {
    title: "Tú y tu objetivo",
    intro: "Tu meta y tus medidas para ajustar el plan a tu punto de partida.",
    steps: [OBJECTIVE_STEP.goal, OBJECTIVE_STEP.data],
    icon: personOutline,
    tone: "teal",
  },
  {
    title: "Hábitos y seguridad",
    intro: "Tu actividad, tus preferencias y unas preguntas de seguridad antes de empezar.",
    steps: [OBJECTIVE_STEP.activity, OBJECTIVE_STEP.preferences, OBJECTIVE_STEP.parq, OBJECTIVE_STEP.nqs, OBJECTIVE_STEP.terms],
    icon: heartOutline,
    tone: "violet",
  },
  {
    title: STEP_TITLES[OBJECTIVE_STEP.generate],
    intro: PAID_STEP_INTRO[OBJECTIVE_STEP.generate],
    steps: [OBJECTIVE_STEP.generate],
    icon: clipboardOutline,
    tone: "blue",
  },
] as const;

const paidPageOf = (step: number) =>
  Math.max(0, PAID_PAGES.findIndex((page) => (page.steps as readonly number[]).includes(step)));

/** Sección adicional de la primera pantalla de la membresía (contactos de emergencia). */
export interface WizardExtraSection {
  title: string;
  intro?: string;
  content: ReactNode;
  /** Clave i18n del problema actual, o null si la sección es válida. */
  error: string | null;
}

function getLocalGate(draft: ObjectiveDraft): GateResult {
  const { issues } = evaluateGate({
    ...draft,
    parq: Array.from(draft.parq, (answer) => answer === 0 || answer === 1 ? answer : null),
    nqs: Array.from(draft.nqs, (answer) => answer === 0 || answer === 1 ? answer : null),
  });
  const validated = [
    ...issues.filter((issue) => issue.step !== OBJECTIVE_STEP.data),
    ...dataIssues(draft, issues),
  ];
  if (draft.pace !== "s" && draft.pace !== "m") {
    validated.push({
      code: "unanswered",
      step: OBJECTIVE_STEP.activity,
      field: "pace",
      messageKey: "Elige un ritmo suave o moderado.",
    });
  }
  if (!currentAcceptance(draft.terms) && !validated.some((issue) => issue.field === "terms")) {
    validated.push({
      code: "terms",
      step: OBJECTIVE_STEP.terms,
      field: "terms",
      messageKey: "Acepta la versión vigente de los términos y el aviso de bienestar.",
    });
  }
  return { ok: validated.length === 0, issues: validated };
}

export function ObjectiveWizard({ draft, onChange, gate, generating, onGenerate, onExit, unitOwner, allowedGoals, presentation, extraSection }: {
  draft: ObjectiveDraft;
  onChange: (patch: Partial<ObjectiveDraft>) => void;
  gate: GateResult | null;
  generating: boolean;
  onGenerate: () => void;
  onExit?: () => void;
  /** Propietario de las preferencias de unidades; por defecto el email del draft. */
  unitOwner?: string;
  allowedGoals?: readonly WellnessGoal[];
  presentation?: "paid";
  /** Solo con presentation="paid": se muestra al final de la primera pantalla. */
  extraSection?: WizardExtraSection;
}) {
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
  const [extraAttempt, setExtraAttempt] = useState(0);
  const extraRef = useRef<HTMLElement>(null);
  const paid = presentation === "paid";
  const { step } = navigation;
  const pageIndex = paidPageOf(step);
  const paidPage = PAID_PAGES[pageIndex];
  const pageSteps: readonly number[] = paid ? paidPage.steps : [step];
  const showExtra = paid && pageIndex === 0 && extraSection !== undefined;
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

  useEffect(() => {
    const field = error?.field ?? navigation.field;
    const control = field
      ? Array.from(content.current?.querySelectorAll<HTMLElement>("[data-wl-field]") ?? [])
          .find((element) => element.dataset.wlField === field)
      : undefined;

    if (
      control &&
      "getInputElement" in control && typeof control.getInputElement === "function" &&
      "setFocus" in control && typeof control.setFocus === "function"
    ) {
      let active = true;
      const focus = control.setFocus.bind(control);
      void Promise.resolve(control.getInputElement()).then(() => {
        if (active) void focus();
      });
      return () => { active = false; };
    }

    if (control) {
      const target = control.matches("button, ion-checkbox")
        ? control
        : control.querySelector<HTMLElement>("button");
      (target ?? heading.current)?.focus();
    } else if (paid) {
      const scroller = heading.current?.closest<HTMLElement>(".screen-scroll");
      if (scroller) scroller.scrollTop = 0;
      heading.current?.focus({ preventScroll: true });
    } else {
      heading.current?.focus();
    }
  }, [navigation, error, paid]);

  useEffect(() => {
    if (!extraAttempt) return;
    const input = extraRef.current?.querySelector<HTMLIonInputElement>("ion-input");
    if (input && typeof input.setFocus === "function") void input.setFocus();
    else extraRef.current?.querySelector<HTMLElement>("button, [tabindex]")?.focus();
  }, [extraAttempt]);

  const goToStep = (nextStep: number, field?: string) => {
    if (generating || !Number.isInteger(nextStep) || nextStep < 0 || nextStep > OBJECTIVE_STEP.generate) return;
    setError(null);
    setExtraAttempt(0);
    setNavigation({ step: nextStep, field });
  };

  const changeDraft = (patch: Partial<ObjectiveDraft>) => {
    // A generation response describes the draft that was submitted.
    setDismissedGate(gate);
    onChange(patch);
  };

  const goForward = () => {
    // Ionic puede actualizar el control antes de entregar su evento a React.
    const patch = pageSteps.includes(OBJECTIVE_STEP.data) && content.current
      ? readMeasurements(content.current, draft, prefs)
      : {};
    const terms = content.current?.querySelector<HTMLIonCheckboxElement>('ion-checkbox[data-wl-field="terms"]');
    if (terms && typeof terms.checked === "boolean") {
      const acceptance = readTerms(terms.checked, draft.terms);
      if (acceptance !== draft.terms) patch.terms = acceptance;
    }
    if (Object.keys(patch).length) changeDraft(patch);
    // Primer problema en el orden visible de la pantalla (sort es estable).
    // El aviso de IMC se muestra en su sitio y bloquea en la revisión, como
    // cuando cada paso validaba solo el suyo: agrupar no lo vuelve más estricto.
    const issue = getLocalGate({ ...draft, ...patch }).issues
      .filter((item) => pageSteps.includes(item.step) && !(paid && item.code === "bmi"))
      .sort((a, b) => pageSteps.indexOf(a.step) - pageSteps.indexOf(b.step))[0];
    if (issue) {
      setError({ ...issue });
      return;
    }
    if (showExtra && extraSection?.error) {
      setError(null);
      setExtraAttempt((value) => value + 1);
      return;
    }
    goToStep(paid ? PAID_PAGES[pageIndex + 1].steps[0] : step + 1);
  };
  const goBack = () => goToStep(paid ? PAID_PAGES[pageIndex - 1].steps[0] : step - 1);
  const atStart = paid ? pageIndex === 0 : step === OBJECTIVE_STEP.goal;

  const visibleError = error && localGate.issues.find(
    (issue) => issue.field === error.field && issue.step === error.step,
  );
  const bmiIssue = pageSteps.includes(OBJECTIVE_STEP.data)
    ? localGate.issues.find((issue) => issue.code === "bmi")
    : undefined;
  const current = paid ? pageIndex + 1 : step + 1;
  const total = paid ? PAID_PAGES.length : TOTAL_STEPS;
  const count = t("Paso {current} de {total}", {
    current: String(current),
    total: String(total),
  });
  const stepProps = { draft, onChange: changeDraft, invalidField: visibleError?.field, errorId };

  const title = t(paid ? paidPage.title : STEP_TITLES[step as keyof typeof STEP_TITLES]);
  const icon = <span className="wl-step-icon"><IonIcon icon={paid ? paidPage.icon : STEP_ICONS[step]} aria-hidden="true" /></span>;
  const progress = {
    role: "progressbar", "aria-label": t("Progreso del objetivo"), "aria-valuemin": 1,
    "aria-valuemax": total, "aria-valuenow": current, "aria-valuetext": count,
  };

  const bmiNotice = bmiIssue && (
    <GateNotice gate={{ ok: false, issues: [bmiIssue] }} onGoToStep={(target) => goToStep(target, bmiIssue.field)} prefs={prefs} />
  );

  const renderStep = (item: number) => (
    <>
      {item === OBJECTIVE_STEP.goal && <GoalStep {...stepProps} allowedGoals={allowedGoals} />}
      {item === OBJECTIVE_STEP.data && <DataStep {...stepProps} prefs={prefs} />}
      {/* Con varios pasos por pantalla, el aviso queda junto a las medidas. */}
      {paid && item === OBJECTIVE_STEP.data && bmiNotice}
      {item === OBJECTIVE_STEP.activity && <ActivityStep {...stepProps} />}
      {item === OBJECTIVE_STEP.preferences && <PreferencesStep {...stepProps} />}
      {item === OBJECTIVE_STEP.parq && <ParqStep {...stepProps} showAnswerCount={paid} />}
      {item === OBJECTIVE_STEP.nqs && <NqsStep {...stepProps} showAnswerCount={paid} />}
      {item === OBJECTIVE_STEP.terms && <TermsStep {...stepProps} />}
      {item === OBJECTIVE_STEP.generate && (
        <>
          <GateNotice
            prefs={prefs}
            gate={finalGate}
            onGoToStep={(target) => {
              const field = finalGate.issues.find((issue) => issue.step === target)?.field;
              goToStep(target, field);
            }}
          />
          <GenerateStep draft={draft} generating={generating} blocked={!finalGate.ok} onGenerate={onGenerate} hideAction={paid} prefs={prefs} />
        </>
      )}
    </>
  );

  return (
    <section className={`wl-wizard${paid ? " wl-wizard--paid" : ""}`} data-tone={paid ? paidPage.tone : STEP_TONES[step]} aria-labelledby={headingId}>
      {paid ? (
        <>
          <div className="wl-paid-progress" {...progress}>
            <span className="wl-step-count" aria-hidden="true">{count}</span>
            <IonProgressBar value={current / total} aria-hidden="true" />
          </div>
          <div className="wl-paid-heading">
            {icon}
            <h1 ref={heading} id={headingId} className="wl-title" tabIndex={-1}>{title}</h1>
            <p>{t(paidPage.intro)}</p>
          </div>
        </>
      ) : (
        <>
          <div className="wl-step-head">
            {icon}
            <div>
              <span className="wl-step-count" aria-hidden="true">{count}</span>
              <h2 ref={heading} id={headingId} className="wl-title" tabIndex={-1}>{title}</h2>
            </div>
          </div>
          <div className="wl-progress" {...progress}>
            <i style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }} />
          </div>
        </>
      )}

      {visibleError && (
        <p id={errorId} className="wl-note wl-note-danger" role="alert">
          {t(visibleError.messageKey, issueParams(visibleError, lang, prefs))}
        </p>
      )}

      <div ref={content} className="wl-content">
        {!paid ? renderStep(step) : pageSteps.length === 1 ? renderStep(pageSteps[0]) : pageSteps.map((item) => (
          <section key={item} className="wl-paid-section" aria-labelledby={`${headingId}-${item}`}>
            <h2 id={`${headingId}-${item}`} className="wl-paid-section-title">
              <IonIcon icon={STEP_ICONS[item]} aria-hidden="true" />
              {t(STEP_TITLES[item as keyof typeof STEP_TITLES])}
            </h2>
            <p className="wl-paid-section-intro">{t(PAID_STEP_INTRO[item])}</p>
            {renderStep(item)}
          </section>
        ))}
        {showExtra && extraSection && (
          <section ref={extraRef} className="wl-paid-section" aria-labelledby={`${headingId}-extra`}>
            <h2 id={`${headingId}-extra`} className="wl-paid-section-title">
              <IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />
              {t(extraSection.title)}
            </h2>
            {extraSection.intro && <p className="wl-paid-section-intro">{t(extraSection.intro)}</p>}
            {extraSection.content}
            {extraAttempt > 0 && extraSection.error && (
              <p className="wl-note wl-note-danger" role="alert">{t(extraSection.error)}</p>
            )}
          </section>
        )}
      </div>
      {!paid && bmiNotice}

      <div className="wl-footer">
        {(!atStart || onExit) && (
          <IonButton
            type="button"
            fill="clear"
            className={paid ? "wl-back" : undefined}
            style={paid ? undefined : { minHeight: 48, "--color": "var(--teal-d)", "--background-focused": "var(--teal-l)" }}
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
        {paid && step === OBJECTIVE_STEP.generate && (
          <GenerateAction generating={generating} blocked={!finalGate.ok} onGenerate={onGenerate} />
        )}
      </div>
    </section>
  );
}
