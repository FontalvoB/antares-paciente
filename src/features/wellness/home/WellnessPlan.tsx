import { useAssessmentProgress } from "./useAssessmentProgress";
import { useEffect, useRef, useState } from "react";
import { IonButton } from "@ionic/react";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import {
  changeMotorAiAdjustment,
  motorPlanUserId,
  MOTOR_PLAN_STATE,
  type MotorDay,
} from "../calendar/motor-plan-api";
import { CONTENT_REVIEW_NOTICE, useMotorDay } from "../calendar/useMotorDay";
import { VitaEntry } from "../vita";
import { WellnessFrame } from "./WellnessFrame";
import { WellnessPlanOverview } from "./WellnessPlanOverview";
import { useWellnessOverview } from "./useWellnessOverview";

/**
 * Pantalla "Tu Plan de Bienestar". Comparte con Inicio el resumen del plan
 * (tarjeta, progreso y módulos) y añade los detalles del Motor 365.
 */
export function WellnessPlan() {
  const { user } = useApp();
  const { t, lang } = useI18n();
  const data = useWellnessOverview(user.nombre);
  const motor = useMotorDay();
  const account = motorPlanUserId();
  const { counts } = useAssessmentProgress(account, data);
  const day =
    motor.kind === "ready"
      ? motor.day.today
      : motor.kind === "legacy"
        ? data.day
        : null;
  const motorStatus =
    motor.kind === "ready"
      ? undefined
      : motor.kind === "locked"
        ? motor.contentReview
          ? CONTENT_REVIEW_NOTICE
          : MOTOR_PLAN_STATE.locked
        : motor.kind === "loading"
          ? "Consultando el plan…"
          : motor.kind === "unlinked"
            ? "Tu cuenta no tiene un plan vinculado."
            : "Día del plan no disponible";
  const syncedDay = motor.kind === "ready" ? motor.day : undefined;
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-ES", {
    maximumFractionDigits: 0,
  });

  return (
    <WellnessFrame title={t("Tu Plan de Bienestar")} module="plan">
      <WellnessPlanOverview
        data={{ ...data, ...(counts ?? { batteriesTotal: 0, batteriesCompleted: 0 }) }}
        day={day}
        motorReady={motor.kind === "ready"}
        statusLabel={motorStatus ? t(motorStatus) : undefined}
        // El titular ya dice "Tu Plan de Bienestar": la tarjeta informa del día.
        cardLabel={
          day === null
            ? t("Objetivo")
            : t("Día {day} de {total}", {
                day: String(day),
                total: String(data.totalDays),
              })
        }
      />
      {account &&
        motor.kind === "ready" &&
        !motor.stale &&
        (motor.day.aiAdjustmentAvailable || motor.day.aiAdjustment) && (
          <PlanAiAdjustment
            key={account + ":" + motor.day.todayLocalDate}
            account={account}
            day={motor.day}
          />
        )}
      {syncedDay?.syncedAt &&
        syncedDay.engine_ver &&
        syncedDay.params_version !== undefined && (
          <div
            className="wh-body"
            aria-label={t("Sincronización del Motor 365")}
          >
            <p>
              <time dateTime={syncedDay.syncedAt}>
                {t("Última sincronización: {time}", {
                  time: new Intl.DateTimeFormat(lang, {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(syncedDay.syncedAt)),
                })}
              </time>
            </p>
            <p>
              {t("Motor {engine} · Parámetros {params}", {
                engine: syncedDay.engine_ver,
                params: number.format(syncedDay.params_version),
              })}
            </p>
            {motor.kind === "ready" && motor.stale && (
              <p role="status">{t("No se pudo actualizar el plan.")}</p>
            )}
          </div>
        )}
      {syncedDay?.why && syncedDay.why.length > 0 && (
        <section className="wh-card" aria-labelledby="wh-adjustments-title">
          <div className="wh-card-head">
            <h2 id="wh-adjustments-title">{t("Por qué cambió tu plan")}</h2>
          </div>
          <ul className="wh-body wh-adjustments">
            {syncedDay.why.map((reason) => (
              <li key={reason.en}>{lang === "en" ? reason.en : reason.es}</li>
            ))}
          </ul>
        </section>
      )}
      <VitaEntry module="plan" docked={false} />
    </WellnessFrame>
  );
}

function PlanAiAdjustment({
  account,
  day,
}: {
  account: string;
  day: MotorDay;
}) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const applied = day.aiAdjustment?.status === "applied";
  const change = async () => {
    if (request.current || !navigator.onLine) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      await changeMotorAiAdjustment(
        account,
        day.today,
        applied ? "DELETE" : "POST",
        controller.signal,
      );
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  return (
    <section
      className="wh-card"
      aria-labelledby="wh-ai-adjustment-title"
      aria-busy={busy}
    >
      <div className="wh-card-head">
        <h2 id="wh-ai-adjustment-title">{t("Ajuste de plan con IA")}</h2>
      </div>
      <p className="wh-body" role="status">
        {busy
          ? t("Actualizando tu plan…")
          : failed
            ? t("No pudimos actualizar tu plan. Intenta de nuevo.")
            : (day.aiAdjustment?.reason[lang] ??
              t("El motor revisa cada propuesta. Puedes volver al plan base."))}
      </p>
      {day.aiAdjustmentAvailable && (
        <IonButton size="default" disabled={busy} onClick={() => void change()}>
          {applied ? t("Volver al plan base") : t("Solicitar ajuste")}
        </IonButton>
      )}
    </section>
  );
}
