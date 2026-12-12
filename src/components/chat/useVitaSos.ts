import { useCallback } from "react";
import { useApp } from "../../context/AppContext";
import { useI18n } from "../../i18n/I18nContext";

// El evento genérico wellness:sos puede iniciar una llamada tras cinco
// segundos. Solo el shell puede aceptar una apertura sin temporizador.
export const VITA_SOS_REVIEW = "vita:sos-review";

export function useVitaSos() {
  const { showToast } = useApp();
  const { t } = useI18n();
  return useCallback(() => {
    const review = new Event(VITA_SOS_REVIEW, { cancelable: true });
    if (window.dispatchEvent(review)) {
      showToast(t("No se abrió el aviso. Usa el botón SOS de la app."), "warn");
    }
  }, [showToast, t]);
}
