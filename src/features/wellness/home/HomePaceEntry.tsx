import { IonButton, IonIcon } from "@ionic/react";
import { chevronForward, speedometerOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { formatPlanDate, PACE_LABEL, type HomePaceEntry as Entry } from "./home-pace";
import "./home-pace.css";

/**
 * Ritmo del plan bajo el objetivo. Es una acción secundaria y silenciosa:
 * abre la revisión del cambio; nunca acelera con un solo toque.
 */
export function HomePaceEntry({ entry, onOpen }: { entry: Exclude<Entry, { kind: "hidden" }>; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const pace = t(PACE_LABEL[entry.pace]);
  // En espera la entrada se queda corta; la fecha completa vive en la hoja y en el nombre accesible.
  const action = entry.kind === "settled" ? t("Ajustar ritmo") : t("Acelerar");
  const spoken = entry.kind === "waiting"
    ? t("Acelerar. Disponible desde el {date}", { date: formatPlanDate(entry.date, lang) }) : action;
  return (
    <IonButton fill="clear" size="small" className="hm2-pace" data-state={entry.kind} onClick={onOpen}
      aria-label={`${pace}. ${spoken}`}>
      <span className="hm2-pace-copy" aria-hidden="true">
        <IonIcon icon={speedometerOutline} />
        <span className="hm2-pace-name">{pace}</span>
        <span className="hm2-pace-dot">·</span>
        <span className="hm2-pace-action">{action}</span>
        <IonIcon className="hm2-pace-chevron" icon={chevronForward} />
      </span>
    </IonButton>
  );
}
