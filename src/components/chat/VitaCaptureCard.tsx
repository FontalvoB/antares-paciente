import { useEffect, useId, useRef, useState } from "react";
import { IonButton, IonIcon, IonSpinner } from "@ionic/react";
import {
  arrowUndoOutline, checkmark, checkmarkCircleOutline, closeOutline, createOutline,
  documentTextOutline, refreshOutline, timeOutline, warningOutline,
} from "ionicons/icons";
import { useI18n } from "../../i18n/I18nContext";
import "./vita-capture.css";

/** Modelo de presentación. Los campos de una propuesta se leen, nunca se reenvían como registro. */
export interface CapturePreview {
  id: string;
  summary: string;
  fields: { label: string; value: string }[];
  expiresAt: string;
  unusual: boolean;
  incomplete?: boolean;
}

export type CaptureDecision = "confirm" | "confirmUnusual" | "cancel" | "edit" | "undo";
export type CaptureResult =
  | { status: "saved"; canUndo?: boolean }
  | { status: "blocked" | "unusual" | "cancelled" | "expired" | "editing" | "undone" };

interface Props {
  proposal: CapturePreview;
  decide: (decision: CaptureDecision, signal: AbortSignal) => Promise<CaptureResult>;
}

export function VitaCaptureCard(props: Props) {
  return <CaptureCard key={props.proposal.id} {...props} />;
}

function CaptureCard({ proposal, decide }: Props) {
  const { t } = useI18n();
  const heading = useId();
  const [result, setResult] = useState<CaptureResult>();
  const [warning, setWarning] = useState(false);
  const [busy, setBusy] = useState<CaptureDecision>();
  const [failed, setFailed] = useState<CaptureDecision>();
  const active = useRef<AbortController | null>(null);
  const deadline = Date.parse(proposal.expiresAt);
  const [expired, setExpired] = useState(!(deadline > Date.now()));

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (result || expired) return;
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const left = deadline - Date.now();
      if (!(left > 0)) setExpired(true);
      else timer = window.setTimeout(check, Math.min(left, 2_147_483_647));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [deadline, expired, result]);

  const run = async (decision: CaptureDecision) => {
    if (active.current || (result && decision !== "undo")) return;
    if (decision !== "undo" && !(deadline > Date.now())) {
      setExpired(true);
      return;
    }
    if (decision === "confirm" && proposal.unusual) {
      setWarning(true);
      return;
    }
    const request = new AbortController();
    active.current = request;
    setBusy(decision);
    setFailed(undefined);
    try {
      const next = await decide(decision, request.signal);
      if (request.signal.aborted) return;
      if (next.status === "unusual") setWarning(true);
      else setResult(next);
    } catch {
      if (!request.signal.aborted) setFailed(decision);
    } finally {
      active.current = null;
      if (!request.signal.aborted) setBusy(undefined);
    }
  };

  const incomplete = proposal.incomplete || !proposal.summary.trim() || proposal.fields.length === 0 ||
    proposal.fields.some(field => !field.label.trim() || !field.value.trim());
  const status = busy ? "pending" : result?.status === "expired" || (!result && expired) ? "expired"
    : failed ? "error" : result?.status ?? (incomplete ? "incomplete" : warning ? "unusual" : "ready");
  const titles = {
    unusual: t("Este valor es inusual. ¿Confirmas que es correcto?"),
    blocked: t("No se puede guardar esta propuesta. Vuelve a consultar a Vita."),
    ready: t("Revisa antes de guardar"),
    incomplete: t("Faltan datos para guardar"),
    pending: busy === "confirm" || busy === "confirmUnusual" ? t("Guardando…") : t("Procesando…"),
    saved: t("Registro guardado"),
    cancelled: t("Registro cancelado"),
    editing: t("Indica a Vita qué quieres cambiar."),
    undone: t("Registro deshecho"),
    expired: t("La propuesta venció. Pide otra a Vita."),
    error: failed === "undo" ? t("No se pudo deshacer el registro.") : t("No se pudo completar la acción."),
  };
  const showDetails = ["ready", "unusual", "incomplete", "pending", "error"].includes(status);
  const icon = status === "saved" ? checkmarkCircleOutline : status === "expired" ? timeOutline
    : status === "error" || status === "unusual" ? warningOutline : status === "editing" ? createOutline
      : status === "cancelled" ? closeOutline : status === "undone" ? arrowUndoOutline : documentTextOutline;
  return (
    <section className="vita-capture" data-state={status} aria-labelledby={heading}>
      <div className="vita-capture-title" role="status" aria-atomic="true">
        {busy ? <IonSpinner name="crescent" aria-hidden="true" /> : <IonIcon icon={icon} aria-hidden="true" />}
        <strong id={heading}>{titles[status]}</strong>
      </div>
      {(showDetails || status === "saved") && <div className="vita-capture-summary">{proposal.summary}</div>}
      {showDetails && proposal.fields.length > 0 && (
        <dl>
          {proposal.fields.map(({ label, value }, i) => (
            <div key={i}><dt>{label}</dt><dd>{value || t("Sin datos")}</dd></div>
          ))}
        </dl>
      )}
      {status === "error" && failed && (
        <IonButton expand="block" onClick={() => void run(failed)}>
          <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />{t("Reintentar")}
        </IonButton>
      )}
      {status === "unusual" && (
        <IonButton expand="block" onClick={() => void run("confirmUnusual")}>{t("Sí, el valor es correcto")}</IonButton>
      )}
      {status === "ready" && (
        <IonButton expand="block" onClick={() => void run("confirm")}>
          <IonIcon slot="start" icon={checkmark} aria-hidden="true" />{t("Confirmar")}
        </IonButton>
      )}
      {(status === "ready" || status === "unusual" || status === "incomplete") && (
        <div className="vita-capture-options">
          <IonButton fill={incomplete ? "solid" : "clear"} onClick={() => void run("edit")}>
            <IonIcon slot="start" icon={createOutline} aria-hidden="true" />{t("Editar")}
          </IonButton>
          <IonButton fill="clear" onClick={() => void run("cancel")}>{t("Cancelar")}</IonButton>
        </div>
      )}
      {status === "saved" && result?.status === "saved" && result.canUndo && (
        <IonButton fill="clear" onClick={() => void run("undo")}>
          <IonIcon slot="start" icon={arrowUndoOutline} aria-hidden="true" />{t("Deshacer")}
        </IonButton>
      )}
    </section>
  );
}
