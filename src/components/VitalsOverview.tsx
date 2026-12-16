import type { Ref } from "react";
import { IonBadge, IonButton, IonIcon, IonSpinner } from "@ionic/react";
import { batteryHalfOutline, bluetooth, createOutline, footstepsOutline, heart, moonOutline, pulseOutline, waterOutline } from "ionicons/icons";
import { useI18n } from "../i18n/I18nContext";
import { WEARABLE_ENABLED } from "../utils/features";
import { WatchIcon3D } from "./icons3d";
import "./vitals-overview.css";

const summaryMetrics = [
  { id: "heartRate", label: "FC", icon: heart },
  { id: "oxygen", label: "SpO2", icon: waterOutline },
  { id: "bloodPressure", label: "Presión", icon: pulseOutline },
  { id: "sleep", label: "Sueño", icon: moonOutline },
  { id: "steps", label: "Pasos", icon: footstepsOutline },
] as const;

type SummaryMetric = typeof summaryMetrics[number]["id"];

interface VitalsOverviewProps {
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  wearable?: {
    connected: boolean;
    connecting: boolean;
    battery?: number;
    onOpen: () => void;
  };
  /** `when` es la fecha corta que se ve; `whenLabel`, la completa que se lee. `today: false` si la lectura es anterior. */
  reading: (metric: SummaryMetric) => { value?: string; unit: string; name?: string; when?: string; whenLabel?: string; today?: boolean };
  onOpenRecords: () => void;
  /** Con destino, cada acceso es un botón que abre esa medición. */
  onOpenMetric?: (metric: SummaryMetric) => void;
  /** Ícono de la pantalla junto al título. */
  icon?: boolean;
  onSync?: () => void;
  syncing?: boolean;
}

export function VitalsOverview({ title, titleRef, wearable, reading, onOpenRecords, onOpenMetric, icon, onSync, syncing }: VitalsOverviewProps) {
  const { t } = useI18n();
  const canOpenWearable = WEARABLE_ENABLED && !!wearable;
  const connected = canOpenWearable && wearable.connected;
  const connecting = canOpenWearable && wearable.connecting;
  const status = connected ? "Conectado" : connecting ? "Conectando…" : "Sin wearable";
  const heroTitle = connected ? "Tu dispositivo está conectado" : connecting ? "Conectando…" : "Conecta tu wearable";
  const heroHint = connected
    ? "Abre el centro de medición para revisar tu wearable."
    : "Mantén el wearable desbloqueado y cerca del teléfono.";
  const actionIcon = connected ? pulseOutline : bluetooth;
  // «De hoy» solo es cierto si ningún valor visible es de otro día.
  const summaryTitle = summaryMetrics.some(({ id }) => reading(id).today === false) ? "Últimas mediciones" : "Mediciones de hoy";
  return (
    <div className="vitals-overview">
      <header className="vo-head">
        <span className="vo-kicker">{t("Registro de mediciones")}</span>
        <div className="vo-title-row">
          {icon && <VitalsMark />}
          <h1 ref={titleRef} tabIndex={-1}>{title}</h1>
          <IonBadge className="vo-status" data-state={connected ? "on" : connecting ? "busy" : "off"}>
            {t(canOpenWearable ? status : "Registro manual")}
            {connected && wearable.battery !== undefined && <span><IonIcon icon={batteryHalfOutline} /> {wearable.battery}%</span>}
          </IonBadge>
        </div>
        <p>{t(canOpenWearable ? "Conecta, revisa y registra tus mediciones de hoy." : "Registra tus mediciones de bienestar de hoy.")}</p>
      </header>
      <section className={`wearable-showcase ${connected ? "is-connected" : connecting ? "is-busy" : ""}`}>
        <div className="wearable-art" aria-hidden="true">
          <span className="wearable-leaf wearable-leaf-left" />
          <span className="wearable-leaf wearable-leaf-right" />
          <div className="wearable-orbit"><WatchIcon3D size={132} face={canOpenWearable ? "bluetooth" : "time"} /></div>
          <span className="wearable-bluetooth">
            {connecting ? <IonSpinner name="crescent" /> : <IonIcon icon={canOpenWearable ? bluetooth : createOutline} />}
          </span>
        </div>
        <h2>{t(canOpenWearable ? heroTitle : summaryTitle)}</h2>
        <p>{t(canOpenWearable ? heroHint : "Revisa tus registros o añade una medición.")}</p>
      </section>
      <div className="wearable-summary" role="group" aria-label={t(summaryTitle)}>
        {summaryMetrics.map(({ id, label, icon }) => {
          const { value, unit, name, when, whenLabel } = reading(id);
          const content = <>
            <span className="wearable-summary-icon" aria-hidden="true"><IonIcon icon={icon} /></span>
            <span>{t(label)}</span>
            <strong>{value || "—"}</strong>
            <small>{unit}</small>
          </>;
          return onOpenMetric ? (
            <button type="button" className="wearable-summary-item is-link" key={id} onClick={() => onOpenMetric(id)}
              aria-label={value ? `${name}: ${value} ${unit}, ${whenLabel}` : `${name}: ${t("Sin registros")}`}>
              {content}
              <span className="vo-when">{when ?? t("Anotar")}</span>
            </button>
          ) : <div className="wearable-summary-item" key={id}>{content}</div>;
        })}
      </div>
      <div className="wearable-sync">
        <IonButton expand="block" className="vo-primary" onClick={canOpenWearable ? wearable.onOpen : onOpenRecords}>
          <IonIcon slot="start" icon={canOpenWearable ? actionIcon : createOutline} />
          {t(canOpenWearable ? connected ? "Abrir centro de medición" : "Ir a conectar el wearable" : "Ver mediciones")}
        </IonButton>
        {connected && onSync && (
          <IonButton expand="block" fill="outline" disabled={syncing} onClick={onSync}>
            {syncing ? <IonSpinner slot="start" name="crescent" /> : <IonIcon slot="start" icon={bluetooth} />}
            {t(syncing ? "Leyendo el accesorio…" : "Sincronizar ahora")}
          </IonButton>
        )}
      </div>
    </div>
  );
}

/** Corazón con pulso dentro del mismo aro claro del reloj. */
function VitalsMark() {
  return (
    <span className="vo-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="20" height="20" fill="none">
        <path className="vo-mark-heart" d="M16 27.2C9.4 22.6 4 18 4 12.1 4 8 7.1 5 10.8 5c2.2 0 4.1 1.1 5.2 2.9C17.1 6.1 19 5 21.2 5 24.9 5 28 8 28 12.1c0 5.9-5.4 10.5-12 15.1Z" />
        <path className="vo-mark-pulse" d="M7.5 15.5h4.2l2-4.4 3.6 8.2 2-3.8h5.2" />
      </svg>
    </span>
  );
}
