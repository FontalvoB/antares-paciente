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
  reading: (metric: SummaryMetric) => { value?: string; unit: string };
  onOpenRecords: () => void;
  onSync?: () => void;
  syncing?: boolean;
}

export function VitalsOverview({ title, titleRef, wearable, reading, onOpenRecords, onSync, syncing }: VitalsOverviewProps) {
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
  return (
    <div className="vitals-overview">
      <header className="vo-head">
        <span className="vo-kicker">{t("Registro de mediciones")}</span>
        <div className="vo-title-row">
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
        <h2>{t(canOpenWearable ? heroTitle : "Mediciones de hoy")}</h2>
        <p>{t(canOpenWearable ? heroHint : "Revisa tus registros o añade una medición.")}</p>
      </section>
      <div className="wearable-summary" role="group" aria-label={t("Mediciones de hoy")}>
        {summaryMetrics.map(({ id, label, icon }) => {
          const { value, unit } = reading(id);
          return (
            <div className="wearable-summary-item" key={id}>
              <span className="wearable-summary-icon" aria-hidden="true"><IonIcon icon={icon} /></span>
              <span>{t(label)}</span>
              <strong>{value || "—"}</strong>
              <small>{unit}</small>
            </div>
          );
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
