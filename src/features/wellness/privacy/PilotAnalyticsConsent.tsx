import { useId, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { IonCheckbox } from "@ionic/react";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import {
  hasPilotAnalyticsConsent, PILOT_ANALYTICS_AVAILABLE, PILOT_ANALYTICS_CONSENT_VERSION, setPilotAnalyticsConsent,
} from "../analytics/pilot-analytics";
import "./wellness-privacy.css";

const TITLE = "Medición del piloto (opcional)";
const LEAD = "Si aceptas, la app enviará al servidor de Vita by Antares avisos asociados a tu cuenta, solo para medir el piloto.";
const SENT_TITLE = "Enviamos avisos sobre";
const SENT = [
  "Cuándo empezaste y terminaste tu registro",
  "Tu plan y el protocolo diario",
  "Evaluaciones",
  "Mediciones que registras",
  "Sincronización con Apple Health",
  "Consultas a Vita y uso de SOS",
] as const;
// Los avisos de sincronización solo existen para Apple Health (iPhone).
const APPLE_SYNC = "Sincronización con Apple Health";
const SENT_DETAIL = "Cada aviso lleva la hora y, a veces, una categoría, como el tipo de medición o cómo la registraste. La hora en que empezaste tu registro solo se envía si aceptas antes de terminarlo.";
const NEVER_TITLE = "Nunca enviamos";
const NEVER = "Tus respuestas, los valores de tus mediciones, el texto de tus mensajes, tu ubicación, tus contactos, tu nombre, tu correo, tu teléfono ni tu dirección.";
const LABEL = "Acepto compartir avisos de uso de la app para medir el piloto.";
const WITHDRAW = {
  journey: "Es opcional, no cambia tu plan y solo aplica a esta cuenta en este dispositivo. Puedes desactivarlo cuando quieras en Privacidad y datos: dejamos de enviar avisos nuevos y los ya enviados no se borran.",
  privacy: "Solo aplica a esta cuenta en este dispositivo. Puedes desactivarlo cuando quieras: dejamos de enviar avisos nuevos y los ya enviados no se borran.",
} as const;
const SAVE_ERROR = "No pudimos guardar tu preferencia. Intenta de nuevo.";

/**
 * AWA-170: opt-in opcional del catálogo de eventos del piloto (v5.1 §7.2): registro, plan, protocolo diario,
 * evaluaciones, mediciones (tipo y canal, sin valores), sincronización con Apple Health, consultas a
 * Vita y SOS. Apagado por defecto.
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
  const Subheading = headingLevel === 2 ? "h3" : "h4";
  const sent = Capacitor.getPlatform() === "android" ? SENT.filter((item) => item !== APPLE_SYNC) : SENT;

  return (
    <section className="wellness-privacy-card pilot-analytics-consent" aria-labelledby={`${id}-title`}>
      <Heading id={`${id}-title`}>{t(TITLE)}</Heading>
      <div className="wellness-privacy-choice">
        {/* Aviso escaneable: frase inicial y dos grupos (qué se envía / qué nunca). */}
        <div id={`${id}-notice`} className="pilot-analytics-notice">
          <p>{t(LEAD)}</p>
          <div className="pilot-analytics-group">
            <Subheading>{t(SENT_TITLE)}</Subheading>
            <ul>{sent.map((item) => <li key={item}>{t(item)}</li>)}</ul>
            <p>{t(SENT_DETAIL)}</p>
          </div>
          <div className="pilot-analytics-group" data-tone="never">
            <Subheading>{t(NEVER_TITLE)}</Subheading>
            <p>{t(NEVER)}</p>
          </div>
        </div>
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
        {/* Ayuda bajo la casilla: la retirada se lee junto a la decisión. */}
        <p id={`${id}-withdraw`} className="pilot-analytics-withdraw">{t(WITHDRAW[context])}</p>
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
