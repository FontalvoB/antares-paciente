import type { CSSProperties } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { checkmark, giftOutline, happyOutline } from "ionicons/icons";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen } from "../../../types";
import type { ProtocolStepId } from "../state/wellness-home-store";
import {
  protocolStepsView,
  type ProtocolStepState,
} from "./home-protocol-steps";
import type { HomeToday } from "./home-today";

/** Los pasos que son módulos llevan la marca del módulo (`MODULE_MARKS`). */
export const ICONS: Record<ProtocolStepId, string> = {
  exercise: MODULE_MARKS.exercise.icon,
  diet: MODULE_MARKS.nutrition.icon,
  vitals: MODULE_MARKS.vitals.icon,
  emotional: happyOutline,
  chest: giftOutline,
};

const STATE_TEXT: Record<ProtocolStepState, string> = {
  done: "Hecho",
  next: "Siguiente",
  todo: "Pendiente",
};

/**
 * Protocolo de hoy visible en Inicio (AWA-214): los cinco pasos con su estado
 * confirmado. Cada paso abre la pantalla donde se completa. No se pinta si el
 * servidor aún no confirmó los pasos.
 */
export function HomeProtocolSteps({
  today,
  onOpenStep,
}: {
  today: HomeToday;
  onOpenStep: (screen: Screen) => void;
}) {
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const steps = protocolStepsView(today);
  if (!steps) return null;
  // Un paso puede completarse con Inicio abierto (p. ej. desde Vita). La paridad de la cuenta
  // cambia el nombre de la animación: los brillos arrancan juntos y la luz cruza la fila en orden,
  // sin remontar los círculos (un toque en curso no se pierde).
  const sync = (today.completedStepIds?.length ?? 0) % 2;
  return (
    <ol
      className="hm2-protocol"
      aria-label={t("Pasos del protocolo")}
      data-motion={reducedMotion ? "reduced" : undefined}
      data-sync={sync}
    >
      {steps.map((step, index) => (
        <li
          key={step.id}
          className="hm2-protocol-item"
          data-state={step.state}
          style={
            {
              "--step-c": `var(--ui-step-${step.id})`,
              "--step-i": index,
            } as CSSProperties
          }
        >
          <IonButton
            fill="clear"
            className="hm2-protocol-step"
            aria-label={`${t(step.label)}: ${t(STATE_TEXT[step.state])}`}
            aria-current={step.state === "next" ? "step" : undefined}
            onClick={() => onOpenStep(step.screen)}
          >
            <span className="hm2-protocol-stack" aria-hidden="true">
              <span className="hm2-protocol-dot">
                <IonIcon
                  icon={step.state === "done" ? checkmark : ICONS[step.id]}
                />
              </span>
              <span className="hm2-protocol-label">{t(step.label)}</span>
            </span>
          </IonButton>
        </li>
      ))}
    </ol>
  );
}
