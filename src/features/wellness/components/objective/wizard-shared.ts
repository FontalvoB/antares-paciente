import { clipboardOutline, compassOutline, fitnessOutline, heartOutline, leafOutline, personOutline, restaurantOutline, shieldCheckmarkOutline } from "ionicons/icons";
import { useEffect } from "react";
import type { ReactNode, RefObject } from "react";
import { OBJECTIVE_STEP, evaluateGate } from "../../domain";
import type { GateIssue, GateResult, ObjectiveDraft } from "../../domain";
import { dataIssues } from "./steps/DataStep";
import { currentAcceptance } from "./steps/TermsStep";

export const STEP_TITLES = {
  [OBJECTIVE_STEP.goal]: "Tu objetivo",
  [OBJECTIVE_STEP.data]: "Tus datos",
  [OBJECTIVE_STEP.activity]: "Actividad y ritmo",
  [OBJECTIVE_STEP.preferences]: "Preferencias de alimentación",
  [OBJECTIVE_STEP.parq]: "Seguridad del ejercicio",
  [OBJECTIVE_STEP.nqs]: "Seguridad de la nutrición",
  [OBJECTIVE_STEP.terms]: "Términos y aviso de bienestar",
  [OBJECTIVE_STEP.generate]: "Revisa tus elecciones",
} as const;

export const stepTitle = (step: number) => STEP_TITLES[step as keyof typeof STEP_TITLES];

export const TOTAL_STEPS = OBJECTIVE_STEP.generate + 1;
export const STEP_ICONS = [compassOutline, personOutline, fitnessOutline, leafOutline,
  heartOutline, restaurantOutline, shieldCheckmarkOutline, clipboardOutline];
export const STEP_TONES = ["teal", "blue", "violet", "green", "violet", "green", "amber", "blue"];
export const PAID_STEP_INTRO = [
  "Empieza por la meta que quieres trabajar con tu plan de bienestar.",
  "Usamos tus medidas para ajustar el plan a tu punto de partida.",
  "Tu actividad habitual nos ayuda a elegir un punto de partida.",
  "Puedes marcar varias preferencias o continuar sin elegir ninguna.",
  "Estas preguntas ayudan a saber si necesitas orientación antes de hacer ejercicio.",
  "Estas preguntas ayudan a saber si necesitas orientación antes de cambiar tu alimentación.",
  "Revisa el aviso y confirma si estás de acuerdo antes de continuar.",
  "Comprueba los datos que usaremos para preparar tus planes.",
] as const;

/** Una pantalla de la sección adicional cuando se reparte en varias. */
export interface WizardExtraStep {
  key: string;
  content: ReactNode;
  /** Clave i18n del problema de esta pantalla, o null. */
  error: string | null;
  /** id del control que corrige `error`; recibe el foco al intentar continuar. */
  focus?: string;
}

/** Sección adicional de la membresía (contactos de emergencia), con su propia pantalla. */
export interface WizardExtraSection {
  title: string;
  intro?: string;
  content: ReactNode;
  /** Clave i18n del problema actual, o null si la sección es válida. */
  error: string | null;
  /**
   * Opcional: la misma sección repartida en pantallas cortas. Si falta, se
   * muestra `content` en una sola pantalla. `error` se comprueba igualmente al
   * salir de la última.
   */
  steps?: readonly WizardExtraStep[];
}

export function getLocalGate(draft: ObjectiveDraft): GateResult {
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

/**
 * Lleva el foco al campo pedido (o al primero con error) y, si no hay campo,
 * al título de la pantalla. `paid` además devuelve el scroll al inicio.
 */
export function useWizardFocus({ content, heading, navigation, error, paid }: {
  content: RefObject<HTMLDivElement | null>;
  heading: RefObject<HTMLHeadingElement | null>;
  navigation: { field?: string };
  error: GateIssue | null;
  paid: boolean;
}) {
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
  }, [navigation, error, paid, content, heading]);
}
