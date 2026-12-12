import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward } from "ionicons/icons";
import pearlSrc from "../../../../assets/home-v2/pearl-home.webp";
import type { NutritionFormat } from "../nutrition-format";

interface VitaWhyProps {
  /** Frases del motor (`why[]`) ya localizadas; se muestran hasta dos. */
  reasons: string[];
  /** Fase del plan, si el motor la trae. */
  phase?: string;
  /** Metas del día para explicar el reparto cuando no hay `why`. */
  goal?: { kcal: number; proteinG: number };
  expanded: boolean;
  onAsk: () => void;
  fmt: NutritionFormat;
}

/**
 * Vita · «Por qué este plan» (N4): 2–3 líneas en lenguaje llano con el porqué
 * del menú de hoy y la fase, y la entrada a Vita con el contexto de Nutrición.
 */
export function VitaWhy({
  reasons,
  phase,
  goal,
  expanded,
  onAsk,
  fmt,
}: VitaWhyProps) {
  const { t, format } = fmt;
  const lines = reasons.slice(0, 2);
  if (!lines.length && goal) {
    lines.push(
      t(
        "Tu menú reparte {kcal} kcal en 4 comidas, con {protein} g de proteína para cuidar tu músculo.",
        {
          kcal: format(Math.round(goal.kcal)),
          protein: format(Math.round(goal.proteinG)),
        },
      ),
    );
  }
  if (!lines.length) return null;
  return (
    <section className="wl-diet-why" aria-labelledby="wl-diet-why-title">
      <img className="wl-diet-why-pearl" src={pearlSrc} alt="" />
      <div className="wl-diet-why-copy">
        <h2 id="wl-diet-why-title">{t("Por qué este plan")}</h2>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {phase && (
          <p className="wl-diet-why-phase">
            {t("Fase del plan: {phase}", { phase })}
          </p>
        )}
        <IonButton
          fill="clear"
          size="small"
          className="wl-diet-why-ask"
          aria-haspopup="dialog"
          aria-expanded={expanded}
          onClick={onAsk}
        >
          {t("Pregúntale a Vita")}
          <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
        </IonButton>
      </div>
    </section>
  );
}
