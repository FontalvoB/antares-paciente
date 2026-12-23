import { IonButton, IonIcon } from "@ionic/react";
import { checkmarkCircleOutline, flagOutline } from "ionicons/icons";
import type { ChatReportSource } from "../../../services/chat/types";
import { useI18n } from "../../../i18n/I18nContext";
import { openVitaReport, useVitaReported } from "./report-store";
import "./vita-report.css";

/**
 * «Reportar respuesta» de una respuesta de Vita. `id` es el del mensaje; la voz
 * no lo tiene estable entre la llamada y el historial, y se identifica por su texto.
 */
export function VitaReportAction({ id, text, executionId, source, last = false }: {
  id?: string;
  text: string;
  executionId?: string | null;
  source: ChatReportSource;
  /** En la llamada la línea visible puede ser del usuario: se nombra qué se reporta. */
  last?: boolean;
}) {
  const { t } = useI18n();
  const key = id ?? `${source}:${text}`;
  const reported = useVitaReported(key);
  if (!text.trim()) return null;
  // Otro elemento, no el mismo botón: `ion-button` no refleja cambios de aria.
  if (reported) {
    return (
      <span className="vita-report-done" data-vita-report={key} tabIndex={-1}>
        <IonIcon icon={checkmarkCircleOutline} aria-hidden="true" />
        {t("Respuesta reportada")}
      </span>
    );
  }
  return (
    <IonButton
      type="button"
      fill="clear"
      className="vita-report-action"
      aria-label={last ? t("Reportar la última respuesta de Vita") : t("Reportar respuesta")}
      aria-haspopup="dialog"
      onClick={() => openVitaReport({ key, text, executionId, source })}
    >
      <IonIcon slot="start" icon={flagOutline} aria-hidden="true" />
      {last ? t("Reportar la última respuesta de Vita") : t("Reportar")}
    </IonButton>
  );
}
