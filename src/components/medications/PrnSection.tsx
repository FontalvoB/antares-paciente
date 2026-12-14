import { useRef, useState } from "react";
import { IonButton, IonIcon, IonInput, IonSkeletonText, IonSpinner } from "@ionic/react";
import { checkmarkCircleOutline, refreshOutline, timeOutline } from "ionicons/icons";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "../../i18n/I18nContext";
import { ApiError } from "../../utils/apiClient";
import { createMedicationRequestId } from "../../utils/medicationsApi";
import { fetchPrn, prnDay, recordPrn } from "../../utils/medicationPrn";
import type { PrnPlan, PrnIntake, PrnRecord } from "../../utils/medicationPrn";
import art from "../../assets/explore/medications.webp";
import "./prn-section.css";

interface Props {
  owner: string;
  date: string;
  now: number;
  canManage: boolean;
  isCurrent: () => boolean;
  onSaved: () => void;
}

export function PrnSection(props: Props) {
  const { owner, date } = props;
  const { t } = useI18n();
  const plans = useQuery({
    queryKey: ["medications", "workspace", owner, "prn", date],
    queryFn: ({ signal }) => fetchPrn(owner, signal),
    retry: false, gcTime: 0, refetchOnWindowFocus: "always",
  });
  const reload = () => void plans.refetch();
  // Servidores anteriores a MED-2 no exponen esta sección.
  if (plans.error instanceof ApiError && [403, 404].includes(plans.error.status)) return null;
  const retry = <IonButton fill="clear" disabled={plans.isFetching} onClick={reload}>
    <IonIcon icon={refreshOutline} slot="start" />{t("Actualizar")}
  </IonButton>;
  return <section className="med-prn" aria-label={t("A demanda")}>
    <h2><IonIcon icon={timeOutline} aria-hidden="true" />{t("A demanda")}</h2>
    {plans.isLoading ? <IonSkeletonText animated aria-label={t("Cargando medicamentos")} /> :
      plans.isError ? <div role="alert">{t("No pudimos cargar tus medicamentos")}{retry}</div> :
      !plans.data?.length ? <div>{t("No tienes pautas a demanda. Consulta con tu médico.")}{retry}</div> :
      plans.data.map(plan => <PrnCard {...props} key={plan.id} plan={plan} reload={reload} />)}
  </section>;
}

function PrnCard({ plan, owner, now, canManage, isCurrent, onSaved, reload }:
  Props & { plan: PrnPlan & { history: PrnIntake[] }; reload: () => void }) {
  const { t, lang } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "failed" | "blocked">("idle");
  const operation = useRef<PrnRecord | null>(null);
  const pending = useRef(false);
  const saving = state === "saving";
  const zone = plan.timeZone;
  const today = prnDay(zone, now);
  const day = (iso: string) => prnDay(zone, Date.parse(iso));
  const history = plan.history.filter(item => today && day(item.occurredAt) === today);
  const locale = lang === "en" ? "en-US" : "es-CO";
  const stamp = (iso: string) => {
    if (!day(iso)) return t("Sin datos");
    return new Intl.DateTimeFormat(locale, {
      timeZone: zone, hour: "2-digit", minute: "2-digit",
      ...(day(iso) !== today && { day: "numeric", month: "short" }),
    }).format(new Date(iso));
  };
  const minutes = plan.minIntervalMinutes;
  const valid = Boolean(today && plan.name?.trim() && plan.unit?.trim() &&
    Number.isFinite(plan.dosage) && plan.dosage > 0 && Number.isInteger(minutes) &&
    minutes > 0 && Number.isInteger(plan.maxPerDay) && plan.maxPerDay > 0);
  const cancel = () => {
    operation.current = null;
    setReason("");
    setConfirm(false);
    setError("");
    setState("idle");
  };
  const submit = async () => {
    if (pending.current || !canManage || !valid || !isCurrent()) return;
    pending.current = true;
    setState("saving");
    try {
      operation.current ??= {
        clientRequestId: createMedicationRequestId(), occurredAt: new Date().toISOString(),
        ...(reason.trim() && { reason: reason.trim() }),
      };
      await recordPrn(owner, plan.id, operation.current);
      if (!isCurrent()) return;
      cancel();
      onSaved();
      reload();
    } catch (failure) {
      if (!isCurrent()) return;
      if (failure instanceof ApiError && ([400, 403, 404, 409, 422].includes(failure.status) || failure.code?.startsWith("VITA_CAPTURE_PRN_"))) {
        const detail = failure.detail ?? failure.message;
        const code = detail.startsWith("VITA_CAPTURE_PRN_") ? detail.split(":")[0] : failure.code;
        setError(code === "VITA_CAPTURE_PRN_INTERVAL"
          ? t("No se guardó la toma. El intervalo no coincide con la pauta.")
          : code === "VITA_CAPTURE_PRN_LIMIT"
            ? t("No se guardó la toma. Supera el máximo diario de la pauta.")
            : failure.status === 409 && failure.detail
              ? failure.detail.replace(/Consulta con tu médico\.?$/i, "").trim()
              : t("No se pudo registrar la toma."));
        setState("blocked");
      } else setState("failed");
    } finally {
      pending.current = false;
    }
  };
  return <article>
    <header><img src={art} alt="" width="48" height="48" />
      <div><h3>{plan.name || t("Sin datos")}</h3>{valid &&
        <p>{t("{dose} por toma", { dose: new Intl.NumberFormat(locale, { maximumSignificantDigits: 15 }).format(plan.dosage) + " " + plan.unit })}</p>}</div>
    </header>
    {valid && <dl>
      <div><dt>{t("Intervalo mínimo")}</dt><dd>{minutes % 60 === 0
        ? t("{n} h", { n: String(minutes / 60) }) : t("{n} min", { n: String(minutes) })}</dd></div>
      <div><dt>{t("Máximo diario")}</dt><dd>{plan.maxPerDay === 1 ? t("1 toma") : t("{n} tomas", { n: String(plan.maxPerDay) })}</dd></div>
      <div><dt>{t("Última toma")}</dt><dd>{plan.history[0] ? stamp(plan.history[0].occurredAt) : t("Sin registro")}</dd></div>
    </dl>}
    {state === "blocked" && <p role="alert">{error} {t("Consulta con tu médico.")}</p>}
    {!valid && <p>{t("Faltan datos de la pauta. Consulta con tu médico.")}</p>}
    {(!valid || state === "blocked") && <IonButton fill="clear" onClick={() => {
      cancel(); reload();
    }}>{t("Actualizar")}</IonButton>}
    {valid && canManage && state !== "blocked" && (confirm ?
      <div className="med-prn-confirm">
        <strong>{t("¿Ya realizaste esta toma?")}</strong>
        <IonInput label={t("Motivo (opcional)")} labelPlacement="stacked" maxlength={200}
          autocomplete="off" value={reason} disabled={saving || state === "failed"}
          onIonInput={event => setReason(event.detail.value ?? "")} />
        {state === "failed" && <p role="alert">{t("No pudimos guardar. Reintenta cuando tengas conexión.")}</p>}
        <IonButton expand="block" disabled={saving} onClick={() => void submit()}>
          {saving && <IonSpinner slot="start" />}{t(state === "failed" ? "Reintentar" : "Confirmar registro")}
        </IonButton>
        <IonButton expand="block" disabled={saving} fill="clear" onClick={cancel}>{t("Cancelar")}</IonButton>
      </div> :
      <IonButton expand="block" onClick={() => setConfirm(true)}>{t("Registrar toma")}</IonButton>)}
    {today && <><strong>{t("Tomas de hoy")}</strong>
      {history.length ? <ul>{history.map(item => <li key={item.id}>
        <IonIcon icon={checkmarkCircleOutline} aria-hidden="true" />
        <time dateTime={item.occurredAt}>{stamp(item.occurredAt)}</time>{item.reason && <span>{item.reason}</span>}
      </li>)}</ul> : <p>{t("Sin tomas registradas hoy.")}</p>}</>}
  </article>;
}
