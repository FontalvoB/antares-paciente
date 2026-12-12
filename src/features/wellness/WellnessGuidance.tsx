import { IonIcon, IonNote } from "@ionic/react";
import { informationCircleOutline } from "ionicons/icons";
import { useEffect, useState } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { apiFetch } from "../../utils/apiClient";
import { motorPlanUserId } from "./calendar/motor-plan-api";

const notices = {
  exercise: "Contenido general de bienestar. Antes de empezar o cambiar tu rutina de ejercicio, consulta a un profesional de la salud. Si sientes dolor intenso o mareo, detén la actividad.",
  diet: "Plan general de alimentación, solo informativo. Antes de cambiar tu alimentación, consulta a un profesional de la salud.",
  vitals: "Tus registros son informativos y no reemplazan la orientación de un profesional de la salud. Consúltalo ante cualquier duda.",
} as const;

interface ReviewNotices {
  state: "baseline" | "approved" | "unavailable";
  notices?: Partial<Record<keyof typeof notices, { es: string; en: string }>>;
}

export function WellnessGuidance({
  kind,
  className,
  icon = false,
  pendingAsGeneral = false,
}: {
  kind: keyof typeof notices;
  className?: string;
  /** Nota de una línea con ícono de información (Nutrición, N13). */
  icon?: boolean;
  /**
   * Con la revisión pendiente o sin red, muestra el aviso general en vez de
   * la línea suelta «pendiente de revisión» (Nutrición, N13).
   */
  pendingAsGeneral?: boolean;
}) {
  const { lang, t } = useI18n();
  const account = motorPlanUserId();
  const [received, setReceived] = useState<{ account: string; notices: ReviewNotices }>();
  useEffect(() => {
    if (!account) return;
    let request: AbortController | undefined;
    const load = () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      void apiFetch<ReviewNotices>("/api/v1/wellness/motor365/notices", {
        expectedUserId: account, signal: current.signal, cache: "no-store",
      }).then(result => {
        if (!current.signal.aborted) setReceived({ account, notices: result });
      }, () => {
        if (!current.signal.aborted) setReceived({ account, notices: { state: "unavailable" } });
      });
    };
    const offline = () => {
      request?.abort();
      setReceived({ account, notices: { state: "unavailable" } });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("focus", load);
    window.addEventListener("online", load);
    window.addEventListener("offline", offline);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("online", load);
      window.removeEventListener("offline", offline);
    };
  }, [account]);

  const review = received?.account === account ? received?.notices : undefined;
  const text = !account || review?.state === "baseline" ? t(notices[kind])
    : review?.state === "approved" && review.notices?.[kind] ? review.notices[kind][lang]
      : pendingAsGeneral ? t(notices[kind])
        : t("Aviso de bienestar pendiente de revisión.");

  return (
    <IonNote role="note" color="dark" className={className} style={{ display: "block" }}>
      {icon && <IonIcon icon={informationCircleOutline} aria-hidden="true" />}
      {icon ? <span>{text}</span> : text}
    </IonNote>
  );
}
