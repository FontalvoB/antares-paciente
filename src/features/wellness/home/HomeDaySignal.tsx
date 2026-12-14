import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";

const strand = "M3 15 C16 15 17 5 28 5 S43 27 55 27 S69 10 80 13 L89 15";

/** Acceso al resumen de hoy. La onda es decorativa, no representa una medición. */
export function HomeDaySignal({ active, onOpen }: { active: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <IonButton className="hm2-day-signal" fill="clear" aria-haspopup="dialog" onClick={onOpen}>
      <span className="hm2-signal-content">
        <svg viewBox="0 0 92 30" fill="none" stroke="currentColor" strokeLinecap="round"
          aria-hidden="true" focusable="false" data-active={active}>
          <path d="M3 15 C19 15 25 26 35 26 S51 3 61 3 S76 15 89 15" opacity=".55" strokeWidth="1.6" />
          <path d="M3 15 C16 15 19 20 31 20 S48 7 60 7 S74 17 89 15" opacity=".38" />
          <path d="M3 15 C18 15 23 10 34 10 S48 22 57 22 S75 13 89 15" opacity=".5" />
          <g>
            <path d={strand} strokeWidth="2" />
            <path className="hm2-signal-pulse" d={strand} pathLength="100" strokeWidth="5" strokeDasharray="0.1 100" />
          </g>
        </svg>
        <span>{t("Tu día")}<IonIcon icon={chevronForward} aria-hidden="true" /></span>
      </span>
    </IonButton>
  );
}
