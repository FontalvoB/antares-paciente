import { IonButton, IonIcon } from "@ionic/react";
import { alertCircleOutline, sparklesOutline } from "ionicons/icons";
import { useI18n } from "../../i18n/I18nContext";

type Action = { label: string; onClick: () => void };

/**
 * Estados de pantalla reutilizables (aw-ux-base): carga con skeleton, vacío
 * que dice qué hacer y error con reintento. Los textos son claves de i18n.
 */
export function ScreenState(
  props:
    | { kind: "loading"; label?: string; rows?: number }
    | {
        kind: "empty";
        title: string;
        message?: string;
        icon?: string;
        action?: Action;
      }
    | { kind: "error"; title: string; message?: string; retry?: () => void },
) {
  const { t } = useI18n();

  if (props.kind === "loading") {
    const rows = props.rows ?? 3;
    return (
      <div
        className="ui-state ui-state-loading"
        role="status"
        aria-busy="true"
        aria-label={t(props.label ?? "Cargando…")}
      >
        {Array.from({ length: rows }, (_, i) => (
          <span key={i} className="ui-skeleton" data-row={i} />
        ))}
      </div>
    );
  }

  if (props.kind === "empty") {
    return (
      <div className="ui-state">
        <IonIcon
          icon={props.icon ?? sparklesOutline}
          aria-hidden="true"
          className="ui-state-icon ui-icon-md"
        />
        <h2 className="ui-state-title">{t(props.title)}</h2>
        {props.message && (
          <p className="ui-state-message">{t(props.message)}</p>
        )}
        {props.action && (
          <IonButton className="ui-state-action" onClick={props.action.onClick}>
            {t(props.action.label)}
          </IonButton>
        )}
      </div>
    );
  }

  return (
    <div className="ui-state ui-state-error" role="alert">
      <IonIcon
        icon={alertCircleOutline}
        aria-hidden="true"
        className="ui-state-icon ui-icon-md"
      />
      <h2 className="ui-state-title">{t(props.title)}</h2>
      {props.message && <p className="ui-state-message">{t(props.message)}</p>}
      {props.retry && (
        <IonButton
          fill="outline"
          className="ui-state-action"
          onClick={props.retry}
        >
          {t("Reintentar")}
        </IonButton>
      )}
    </div>
  );
}
