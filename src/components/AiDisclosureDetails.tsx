import type { ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { IonIcon, IonItem, IonLabel, IonList } from "@ionic/react";
import {
  chatbubbleEllipsesOutline, cloudOutline, hardwareChipOutline, imageOutline,
  informationCircleOutline, layersOutline, lockClosedOutline, micOutline,
  optionsOutline, personCircleOutline, pulseOutline, timeOutline,
} from "ionicons/icons";
import { useI18n } from "../i18n/I18nContext";

const DATA = [
  { icon: chatbubbleEllipsesOutline, label: "Chat y voz", text: "Tus mensajes y el audio cuando usas el asistente de voz." },
  { icon: imageOutline, label: "Fotos que eliges", text: "Fotos de comidas o exámenes de laboratorio que elijas analizar." },
  { icon: personCircleOutline, label: "Perfil y plan", text: "Solo el contexto necesario para responderte." },
  { icon: pulseOutline, label: "Bienestar sincronizado", text: "Si sincronizas Apple Health, Vita puede usar pasos, distancia, energía activa y sueño para personalizar la respuesta." },
] as const;
// Android no ofrece Health Connect en esta versión, pero la cuenta puede tener
// estos datos (por ejemplo, de otro dispositivo) y Vita puede usarlos.
const SYNCED_ANDROID = "Vita puede usar los pasos, la distancia, la energía activa y el sueño registrados en tu cuenta para personalizar la respuesta.";

const PROVIDERS = [
  { icon: hardwareChipOutline, name: "Anthropic, PBC", text: "Modelos Claude para texto y análisis" },
  { icon: layersOutline, name: "OpenAI, L.L.C.", text: "Modelos GPT para texto y análisis de imágenes" },
  { icon: micOutline, name: "ElevenLabs, Inc.", text: "Voz del asistente" },
  { icon: cloudOutline, name: "Amazon Web Services", text: "Alojamiento y almacenamiento en Estados Unidos" },
] as const;

function DetailSection({ id, title, icon, children }: { id: string; title: string; icon: string; children: ReactNode }) {
  return (
    <section className="ai-detail-section" aria-labelledby={id}>
      <h2 id={id}><IonIcon icon={icon} aria-hidden="true" />{title}</h2>
      {children}
    </section>
  );
}

export function AiDisclosureDetails() {
  const { t } = useI18n();
  const android = Capacitor.getPlatform() === "android";
  return (
    <>
      <DetailSection id="ai-data" title={t("Qué datos se envían")} icon={layersOutline}>
        <IonList lines="none" className="ai-info-list">
          {DATA.map((item) => (
            <IonItem key={item.label}>
              <span slot="start" className="ai-detail-icon"><IonIcon icon={item.icon} aria-hidden="true" /></span>
              <IonLabel className="ion-text-wrap">
                <h3>{t(item.label)}</h3>
                <p>{t(android && item.label === "Bienestar sincronizado" ? SYNCED_ANDROID : item.text)}</p>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
        <p className="ai-callout"><IonIcon icon={lockClosedOutline} aria-hidden="true" />{t("No enviamos tu documento, correo ni teléfono.")}</p>
      </DetailSection>

      <DetailSection id="ai-providers" title={t("A quién se envían")} icon={cloudOutline}>
        <p>{t("Estos proveedores procesan los datos por cuenta de Vita by Antares.")}</p>
        <IonList lines="none" className="ai-provider-list">
          {PROVIDERS.map((provider) => (
            <IonItem key={provider.name}>
              <IonLabel className="ion-text-wrap">
                <IonIcon icon={provider.icon} aria-hidden="true" />
                <h3>{provider.name}</h3>
                <p>{t(provider.text)}</p>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      </DetailSection>

      <DetailSection id="ai-use" title={t("Uso e historial")} icon={timeOutline}>
        <p>{t("Usamos los datos para responder, transcribir voz, analizar imágenes y apoyar tu plan.")}</p>
        <p>{t("Las conversaciones se guardan en tu historial y puedes borrarlas. No se usan para publicidad ni se venden.")}</p>
      </DetailSection>

      <DetailSection id="ai-rights" title={t("Tus derechos")} icon={optionsOutline}>
        <p>{t("Puedes rechazar el permiso y seguir usando la app sin IA.")}</p>
        <p>{t("Retíralo cuando quieras en Perfil > Privacidad de IA.")}</p>
        <p className="ai-callout"><IonIcon icon={informationCircleOutline} aria-hidden="true" />{t("La IA ofrece orientación general y no sustituye a tu equipo de salud.")}</p>
      </DetailSection>
    </>
  );
}
