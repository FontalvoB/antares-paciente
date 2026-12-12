import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { CompanionOrb } from "../../../components/brand/CompanionOrb";

/** Línea de Vita con el porqué del día y la entrada al chat con este contexto. */
export function ExerciseVita({ text, expanded, onAsk }: { text?: string; expanded: boolean; onAsk: () => void }) {
  const { t } = useI18n();
  return (
    <section className="ex-vita" aria-label={t("Vita")}>
      <span className="ex-vita-pearl"><CompanionOrb inline paused={expanded} /></span>
      <div className="ex-vita-copy">
        {text && <p className="ex-vita-text">{text}</p>}
        <IonButton
          fill="clear"
          size="small"
          className="ex-link ex-vita-ask"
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
