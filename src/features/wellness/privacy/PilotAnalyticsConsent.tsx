import { useId, useState } from "react";
import { IonCheckbox } from "@ionic/react";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import {
  hasPilotAnalyticsConsent, PILOT_ANALYTICS_AVAILABLE, PILOT_ANALYTICS_CONSENT_VERSION, setPilotAnalyticsConsent,
} from "../analytics/pilot-analytics";
import "./wellness-privacy.css";

const TITLE = "Medición del piloto (opcional)";
const NOTICE = "Si aceptas, la app enviará al servidor de Agentic Wellness IA un único aviso: que tu plan se generó y la hora en que ocurrió. Lo usamos solo para medir el piloto. El aviso no incluye tus respuestas a los cuestionarios ni datos médicos.";
const LABEL = "Acepto compartir el aviso de plan generado para medir el piloto.";
const WITHDRAW = {
  journey: "Es opcional y no cambia tu plan. Puedes desactivarlo cuando quieras en Privacidad y datos. Al desactivarlo dejamos de enviar avisos nuevos; los que ya se enviaron no se borran.",
  privacy: "Puedes desactivarlo cuando quieras. Al desactivarlo dejamos de enviar avisos nuevos; los que ya se enviaron no se borran.",
} as const;
const SAVE_ERROR = "No pudimos guardar tu preferencia. Intenta de nuevo.";

/**
 * AWA-170: opt-in opcional del evento `plan_generado`, apagado por defecto.
 * La identidad es la del JWT de la sesión; sin sesión o fuera del piloto no se muestra.
 * El envío, la cola y el borrado viven en `analytics/pilot-analytics`.
 */
export function PilotAnalyticsConsent({ context, headingLevel = 2 }: {
  context: "journey" | "privacy";
  headingLevel?: 2 | 3;
}) {
  const owner = sessionUserId(getAccessToken());
  if (!PILOT_ANALYTICS_AVAILABLE || !owner) return null;
  return <OwnerConsent key={owner} owner={owner} context={context} headingLevel={headingLevel} />;
}

function OwnerConsent({ owner, context, headingLevel }: {
  owner: string;
  context: "journey" | "privacy";
  headingLevel: 2 | 3;
}) {
  const { t } = useI18n();
  const id = useId();
  const [, refresh] = useState(0);
  const [error, setError] = useState(false);
  const accepted = hasPilotAnalyticsConsent(owner);
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <section className="wellness-privacy-card pilot-analytics-consent" aria-labelledby={`${id}-title`}>
      <Heading id={`${id}-title`}>{t(TITLE)}</Heading>
      <div className="wellness-privacy-choice">
        <p id={`${id}-notice`}>{t(NOTICE)}</p>
        <p id={`${id}-withdraw`}>{t(WITHDRAW[context])}</p>
        <div className="wellness-privacy-consent">
          <IonCheckbox
            labelPlacement="end"
            justify="start"
            checked={accepted}
            aria-describedby={`${id}-notice ${id}-withdraw ${id}-meta`}
            onIonChange={(event) => {
              const next = event.detail.checked;
              let saved = false;
              try { saved = setPilotAnalyticsConsent(owner, next); } catch { saved = false; }
              setError(!saved);
              // Si no se guardó, la casilla vuelve al estado persistido.
              if (!saved && event.target) event.target.checked = hasPilotAnalyticsConsent(owner);
              refresh((value) => value + 1);
            }}
          >
            {t(LABEL)}
          </IonCheckbox>
        </div>
        <p id={`${id}-meta`} className="wellness-privacy-meta" data-state={accepted ? "accepted" : "pending"}>
          {t("Versión {version}", { version: PILOT_ANALYTICS_CONSENT_VERSION })}
          {" · "}
          {accepted ? t("Activada") : t("Desactivada")}
        </p>
        {error && <p role="alert" className="wellness-privacy-error">{t(SAVE_ERROR)}</p>}
      </div>
    </section>
  );
}
