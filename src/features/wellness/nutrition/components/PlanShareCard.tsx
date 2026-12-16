import { useEffect, useState } from "react";
import { IonButton, IonIcon, IonSegment, IonSegmentButton, IonSpinner } from "@ionic/react";
import { shareSocialOutline } from "ionicons/icons";
import type { NutritionFormat } from "../nutrition-format";
import { planShareText, sharePlanText, SHARE_FOLLOWING_DAYS } from "../plan-share";
import type { SharePeriod, ShareDay } from "../plan-share";

/** Días siguientes a hoy; `endsEarly` si el plan termina antes del final del periodo. */
export interface FollowingDays {
  days: ShareDay[];
  endsEarly?: boolean;
}

interface PlanShareCardProps {
  /** El día de hoy tal como lo muestra la pantalla (con los cambios de plato). */
  today: ShareDay;
  /** Días que siguen a hoy. Rechaza si no se pudo leer el periodo completo. */
  loadFollowing: (count: number, signal: AbortSignal) => Promise<FollowingDays>;
  onShared: (outcome: "copied" | "failed") => void;
  fmt: NutritionFormat;
  /** Encima se muestra el plan del equipo: aclarar que se comparte el menú de Hoy. */
  menuFromToday?: boolean;
}

type Prepared =
  | { status: "loading"; period: SharePeriod }
  | { status: "ready"; period: SharePeriod; data: FollowingDays }
  | { status: "error"; period: SharePeriod };

const PERIODS: { value: SharePeriod; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
];

/**
 * AWA-249: «Compartir plan» de hoy, la semana o el mes. La semana y el mes se
 * preparan al elegirlos para que el toque en «Compartir» abra la hoja del sistema
 * sin esperar a la red. Datos de salud: Vita no ve ni pulsa estos controles.
 */
export function PlanShareCard({ today, loadFollowing, onShared, fmt, menuFromToday = false }: PlanShareCardProps) {
  const { t } = fmt;
  const [period, setPeriod] = useState<SharePeriod>("today");
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (period === "today") return;
    const controller = new AbortController();
    loadFollowing(SHARE_FOLLOWING_DAYS[period], controller.signal).then(
      (data) => { if (!controller.signal.aborted) setPrepared({ status: "ready", period, data }); },
      () => { if (!controller.signal.aborted) setPrepared({ status: "error", period }); },
    );
    return () => controller.abort();
    // loadFollowing cambia en cada render del orquestador; se prepara por periodo e intento.
  }, [period, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = period === "today" ? null : prepared?.period === period ? prepared : { status: "loading" as const };
  const ready = period === "today" || current?.status === "ready";
  const failed = current?.status === "error";

  const share = async () => {
    if (!ready || sharing) return;
    const following = current?.status === "ready" ? current.data : { days: [] };
    const text = planShareText([today, ...following.days], period, fmt, { endsEarly: following.endsEarly });
    const title = period === "today" ? t("Mi plan de hoy")
      : period === "week" ? t("Mi plan de la semana") : t("Mi plan del mes");
    setSharing(true);
    try {
      const outcome = await sharePlanText(title, text);
      if (outcome === "copied") onShared("copied");
    } catch {
      onShared("failed");
    } finally {
      setSharing(false);
    }
  };

  return (
    <section className="wl-glass wl-diet-preferences-card" aria-labelledby="wl-diet-share-title" data-vita-block="true">
      <h2 id="wl-diet-share-title">{t("Compartir plan")}</h2>
      <p>{t("Envía tu menú y tu ejercicio por correo, WhatsApp u otra app. Lo compartes tú; la app no lo envía.")}</p>
      {menuFromToday && (
        <p className="wl-diet-meta">{t("Comparte el menú del día de la pestaña Hoy, no el plan de tu equipo.")}</p>
      )}
      <IonSegment
        value={period}
        aria-label={t("Periodo a compartir")}
        data-vita-block="true"
        onIonChange={(event) => setPeriod((event.detail.value as SharePeriod) ?? "today")}
      >
        {PERIODS.map((item) => (
          <IonSegmentButton key={item.value} value={item.value} data-vita-block="true">
            {t(item.label)}
          </IonSegmentButton>
        ))}
      </IonSegment>
      {current?.status === "loading" && (
        <p role="status" className="wl-diet-meta">{t("Preparando los próximos días…")}</p>
      )}
      {period !== "today" && current?.status === "ready" && (
        <p className="wl-diet-meta">
          {t("Hoy es el plan vigente; los días siguientes son una proyección y pueden cambiar con tus registros.")}
        </p>
      )}
      {failed && (
        <div role="alert">
          <p>
            {t("No pudimos traer los próximos días. Inténtalo más tarde; mientras tanto puedes compartir el plan de hoy.")}
          </p>
          <IonButton fill="clear" data-vita-block="true" onClick={() => {
            setPrepared(null);
            setAttempt((value) => value + 1);
          }}>
            {t("Reintentar")}
          </IonButton>
        </div>
      )}
      <div className="wl-diet-actions">
        <IonButton data-vita-block="true" disabled={!ready || sharing} onClick={() => void share()}>
          {sharing || current?.status === "loading"
            ? <IonSpinner name="crescent" aria-hidden="true" />
            : <IonIcon icon={shareSocialOutline} slot="start" aria-hidden="true" />}
          {t("Compartir plan")}
        </IonButton>
        {failed && (
          <IonButton fill="outline" data-vita-block="true" onClick={() => setPeriod("today")}>
            {t("Compartir solo hoy")}
          </IonButton>
        )}
      </div>
    </section>
  );
}
