import { Capacitor } from "@capacitor/core";
import { IonIcon, IonItem, IonLabel, IonToggle } from "@ionic/react";
import { phonePortraitOutline } from "ionicons/icons";
import { useHapticsPreference } from "../hooks/useHapticsPreference";
import { selection } from "../services/haptics";
import { useT } from "../i18n/I18nContext";
import "./haptics-setting.css";

/**
 * Interruptor accesible para filas de preferencias. Ionic vibra en su propio
 * manejador de toque sin mirar la preferencia de háptica, así que el IonToggle
 * solo se dibuja y el control real es un checkbox con rol de switch.
 */
export function SettingSwitch({ label, checked, disabled, onChange, showLabel, slot }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (next: boolean) => void; showLabel?: boolean; slot?: string;
}) {
  return (
    <label slot={slot} className="haptics-switch">
      {showLabel && <span>{label}</span>}
      <IonToggle checked={checked} disabled={disabled} inert aria-hidden="true" />
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled}
        onChange={event => onChange(event.currentTarget.checked)} />
    </label>
  );
}

export function HapticsSwitch({ label, showLabel, slot }: { label: string; showLabel?: boolean; slot?: string }) {
  const [enabled, setEnabled] = useHapticsPreference();
  return <SettingSwitch label={label} showLabel={showLabel} slot={slot} checked={enabled} onChange={next => {
    setEnabled(next);
    if (next) selection();
  }} />;
}

/**
 * Interruptor de háptica en "Cuenta y preferencias" (AWA-204). Misma fila que
 * Idioma o Notificaciones. Solo en la app nativa: en web no hay háptica y el
 * interruptor no tendría efecto.
 */
export function HapticsSetting() {
  const t = useT();
  if (!Capacitor.isNativePlatform()) return null;
  return (
    <IonItem detail={false} className="pf-menu-row">
      <span slot="start" className="pf-menu-icon neutral">
        <IonIcon icon={phonePortraitOutline} aria-hidden="true" />
      </span>
      <IonLabel className="ion-text-wrap">
        <h3>{t("Vibración al tocar")}</h3>
        <p>{t("Respuesta táctil al elegir y completar")}</p>
      </IonLabel>
      <HapticsSwitch slot="end" label={t("Vibración al tocar")} />
    </IonItem>
  );
}
