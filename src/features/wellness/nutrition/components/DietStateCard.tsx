import { IonButton, IonIcon } from "@ionic/react";
import {
  cloudOfflineOutline,
  lockClosedOutline,
  restaurantOutline,
} from "ionicons/icons";
import type { NutritionFormat } from "../nutrition-format";

type DietState = "error" | "unlinked" | "locked";

interface DietStateCardProps {
  state: DietState;
  /** Texto propio para `locked` (p. ej. revisión de contenido). */
  detail?: string;
  onRetry: () => void;
  onAskVita: () => void;
  fmt: NutritionFormat;
}

const COPY: Record<DietState, { icon: string; title: string; body: string }> = {
  error: {
    icon: cloudOfflineOutline,
    title: "No pudimos cargar tu menú de hoy",
    body: "Revisa tu conexión e inténtalo de nuevo. El agua se sigue guardando.",
  },
  unlinked: {
    icon: restaurantOutline,
    title: "Tu menú llega con tu plan",
    body: "Cuando tu equipo active tu plan, aquí verás qué comer en cada momento. Mientras tanto, Vita te orienta.",
  },
  locked: {
    icon: lockClosedOutline,
    title: "Plan en revisión",
    body: "Tu equipo está revisando tu plan. Vuelve más tarde para ver tu menú.",
  },
};

/** Estados sin menú (N6): qué pasó, qué hacer y una salida clara. */
export function DietStateCard({
  state,
  detail,
  onRetry,
  onAskVita,
  fmt,
}: DietStateCardProps) {
  const { t } = fmt;
  const copy = COPY[state];
  const retry = state === "error";
  return (
    <section
      className="wl-diet-state"
      role={retry ? "alert" : "status"}
      aria-labelledby="wl-diet-state-title"
    >
      <IonIcon icon={copy.icon} aria-hidden="true" />
      <h2 id="wl-diet-state-title">{t(copy.title)}</h2>
      <p>{detail ?? t(copy.body)}</p>
      <IonButton
        expand="block"
        className="wl-diet-state-primary"
        onClick={retry ? onRetry : onAskVita}
      >
        {retry ? t("Reintentar") : t("Pregúntale a Vita")}
      </IonButton>
    </section>
  );
}
