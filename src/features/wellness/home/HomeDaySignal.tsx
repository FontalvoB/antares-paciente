import { IonButton } from "@ionic/react";
import { useState } from "react";
import type { HomeInsight } from "./home-insights";
import { useI18n } from "../../../i18n/I18nContext";

const strand = "M3 15 C16 15 17 5 28 5 S43 27 55 27 S69 10 80 13 L89 15";

/** La onda es decorativa. Los datos se recorren a demanda, sin temporizador. */
export function HomeDaySignal({ active, insights }: { active: boolean; insights: HomeInsight[] }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const selected = index < insights.length ? index : 0;
  const item = insights[selected];
  const content = (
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
      {item && (
        <span className="hm2-signal-reading" aria-live="polite" aria-atomic="true">
          <strong>{item.headline}</strong>
          <span>{item.detail}</span>
        </span>
      )}
      {insights.length > 1 && (
        <span className="hm2-signal-pages" aria-hidden="true">
          {insights.map((_, i) => <i key={i} data-current={i === selected} />)}
        </span>
      )}
    </span>
  );
  if (insights.length < 2) return content;
  return (
    <IonButton className="hm2-day-signal" data-vita-read=""
      fill="clear" onClick={() => setIndex((selected + 1) % insights.length)}>
      {content}
      <span className="wl-sr-only">{t("Ver el siguiente dato")}</span>
    </IonButton>
  );
}
