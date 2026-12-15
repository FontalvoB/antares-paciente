import { IonButton, IonIcon } from "@ionic/react";
import { chevronBack } from "ionicons/icons";
import { useI18n } from "../../i18n/I18nContext";

/**
 * Botón de volver del shell (aw-ux-base): chevron de 24 px y nombre del
 * destino, como en iOS. Target táctil ≥ 44 px y nombre accesible explícito.
 * `label` es una clave de i18n (ver `SCREEN_LABELS`).
 */
export function BackButton({
  label,
  onBack,
  compact = false,
}: {
  label: string;
  onBack: () => void;
  /** Solo chevron (la etiqueta queda en el nombre accesible). */
  compact?: boolean;
}) {
  const { t } = useI18n();
  const destination = t(label);
  return (
    <IonButton
      fill="clear"
      className="ui-back"
      data-vita-read="navigation"
      data-compact={compact || undefined}
      aria-label={t("Volver a {destino}", { destino: destination })}
      onClick={onBack}
    >
      <IonIcon
        slot="start"
        icon={chevronBack}
        aria-hidden="true"
        className="ui-icon-md"
      />
      {!compact && <span className="ui-back-label">{destination}</span>}
    </IonButton>
  );
}
