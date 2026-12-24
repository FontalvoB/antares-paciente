import { useEffect, useRef, useState } from "react";
import { IonButton, IonNote, IonRadio, IonRadioGroup, IonSpinner, IonTextarea } from "@ionic/react";
import { ChatRichText } from "../../../components/ChatRichText";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { CHAT_REPORT_COMMENT_MAX, reportChatReply } from "../../../services/chat/chat-service";
import type { ChatReportReason } from "../../../services/chat/types";
import { ApiError } from "../../../utils/apiClient";
import { closeVitaReport, markVitaReported, resetVitaReports, useVitaReportTarget } from "./report-store";
import type { VitaReportTarget } from "./report-store";
import "./vita-report.css";

const TITLE_ID = "vita-report-title";
const QUOTE_ID = "vita-report-quote";
const REASONS_ID = "vita-report-reasons";

/** Hoja única para reportar una respuesta de Vita, encima de cualquier superficie. */
export function VitaReportHost() {
  const { t } = useI18n();
  const target = useVitaReportTarget();
  // El contenido sigue montado mientras la hoja termina de cerrarse.
  const [closing, setClosing] = useState(false);
  const sending = useRef(false);
  const close = () => { if (!sending.current) setClosing(true); };

  useEffect(() => resetVitaReports, []);

  return (
    <PatientSheet
      className="vita-report-sheet"
      heading={t("Reportar respuesta")}
      headingId={TITLE_ID}
      isOpen={target !== null && !closing}
      // Un gesto durante el envío no debe ocultar si el reporte llegó o no.
      canDismiss={async () => !sending.current}
      onRequestClose={close}
      onDidDismiss={() => {
        const key = target?.key;
        setClosing(false);
        closeVitaReport();
        // Tras enviar, el botón que abrió la hoja ya no existe: el foco pasa a
        // la confirmación, después de que Ionic suelte el foco de la hoja.
        requestAnimationFrame(() => {
          const done = [...document.querySelectorAll<HTMLElement>(".vita-report-done")]
            .filter((node) => node.dataset.vitaReport === key && node.getClientRects().length > 0).at(-1);
          done?.focus({ preventScroll: true });
        });
      }}
    >
      {target && <ReportForm key={target.key} target={target} sending={sending} onSent={() => setClosing(true)} />}
    </PatientSheet>
  );
}

function ReportForm({ target, sending, onSent }: {
  target: VitaReportTarget;
  sending: { current: boolean };
  onSent: () => void;
}) {
  const { t } = useI18n();
  const { showToast } = useApp();
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "failed" | "limited">("idle");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      sending.current = false;
    };
  }, [sending]);

  const reasons: { value: ChatReportReason; label: string }[] = [
    { value: "offensive", label: t("Ofensiva o inapropiada") },
    { value: "unsafe", label: t("Peligrosa para mi salud o mi seguridad") },
    { value: "inaccurate", label: t("Incorrecta o engañosa") },
    { value: "other", label: t("Otro motivo") },
  ];

  const submit = async () => {
    if (!reason || sending.current) return;
    sending.current = true;
    setStatus("sending");
    try {
      await reportChatReply({
        executionId: target.executionId,
        reason,
        comment,
        replyText: target.text,
        source: target.source,
      });
      if (!mounted.current) return;
      sending.current = false;
      markVitaReported(target.key);
      showToast(t("Gracias. Recibimos tu reporte."));
      onSent();
    } catch (error) {
      if (!mounted.current) return;
      sending.current = false;
      setStatus(error instanceof ApiError && error.status === 429 ? "limited" : "failed");
    }
  };

  const busy = status === "sending";
  const failed = status === "failed" || status === "limited";
  return (
    <div className="vita-report">
      <p className="vita-report-label" id={QUOTE_ID}>{t("Respuesta de Vita")}</p>
      <div className="vita-report-quote" role="group" aria-labelledby={QUOTE_ID} tabIndex={0}>
        <ChatRichText text={target.text} />
      </div>
      <p className="vita-report-label" id={REASONS_ID}>{t("¿Qué problema tiene?")}</p>
      <IonRadioGroup
        aria-labelledby={REASONS_ID}
        value={reason}
        onIonChange={(event) => setReason(event.detail.value as ChatReportReason)}
      >
        {reasons.map(({ value, label }) => (
          <IonRadio key={value} mode="md" value={value} disabled={busy} labelPlacement="end" justify="start" className="vita-report-reason">
            {label}
          </IonRadio>
        ))}
      </IonRadioGroup>
      {/* `md`: en iOS, Ionic no pinta ni el círculo sin marcar ni el borde del campo. */}
      <IonTextarea
        mode="md"
        className="vita-report-comment"
        label={t("Comentario (opcional)")}
        labelPlacement="stacked"
        fill="outline"
        rows={3}
        maxlength={CHAT_REPORT_COMMENT_MAX}
        value={comment}
        disabled={busy}
        onIonInput={(event) => setComment(event.detail.value ?? "")}
      />
      <p className="vita-report-privacy">{t("Con tu reporte enviaremos el texto de esta respuesta.")}</p>
      {failed && (
        <IonNote className="vita-report-error" role="alert">
          {status === "limited"
            ? t("Has enviado varios reportes en poco tiempo. Inténtalo de nuevo más tarde.")
            : t("No pudimos enviar tu reporte. Inténtalo de nuevo.")}
        </IonNote>
      )}
      <IonButton expand="block" className="vita-report-send" disabled={!reason || busy} onClick={() => void submit()}>
        {busy && <IonSpinner slot="start" name="crescent" aria-hidden="true" />}
        {busy ? t("Enviando…") : failed ? t("Reintentar") : t("Enviar reporte")}
      </IonButton>
    </div>
  );
}
