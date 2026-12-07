import { useCallback, useEffect, useId, useRef, useState } from "react";
import { IonButton, IonIcon, IonModal, IonSpinner } from "@ionic/react";
import {
  alertCircleOutline,
  checkmarkCircle,
  closeOutline,
  copyOutline,
  logoWhatsapp,
  refreshOutline,
} from "ionicons/icons";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { useApp } from "../context/AppContext";
import { useT } from "../i18n/I18nContext";
import { ApiError } from "../utils/apiClient";
import {
  getWhatsAppLinkStatus,
  issueWhatsAppLinkCode,
  whatsAppChatUrl,
  type WhatsAppLinkCode,
} from "../utils/whatsappLinkApi";
import { wellnessSheetAnimation } from "../utils/wellnessSheetAnimation";

type View =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "unavailable" }
  | { kind: "inactive" }
  | { kind: "linked" }
  | { kind: "ready" }
  | { kind: "code"; code: WhatsAppLinkCode; deadline: number };

/** Vigencia del código en el backend (10 minutos). */
const CODE_TTL_MS = 10 * 60 * 1000;

/**
 * Plazo local del código, medido desde que llegó. `expiresAt` viene con el
 * reloj del servidor; con el del teléfono adelantado el código se vería vencido
 * al instante, y atrasado se vería vigente cuando el bot ya lo rechaza.
 */
function localDeadline(code: WhatsAppLinkCode, receivedAt: number) {
  const serverTtl = Date.parse(code.expiresAt) - receivedAt;
  const ttl = serverTtl > 0 && serverTtl <= CODE_TTL_MS ? serverTtl : CODE_TTL_MS;
  return receivedAt + ttl;
}

type StatusResult = "unavailable" | "linked" | "ready" | "failed" | "superseded";

const STEPS = [
  "Genera tu código.",
  "Envíalo por WhatsApp desde el número que quieres vincular.",
  "Listo: Vita te responde en ese chat.",
];

function remainingSeconds(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * AWA-110: hoja de Perfil para vincular WhatsApp sin documento. El paciente
 * genera un código de un solo uso y lo envía al bot; al volver a la app se
 * revisa el estado. Se monta solo mientras está abierta.
 */
export function WhatsAppLinkSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { showToast } = useApp();
  const titleId = useId();
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // Contadores separados: una consulta de estado al volver a la app no debe
  // descartar un código recién emitido (el servidor ya reemplazó el anterior).
  const statusRequest = useRef(0);
  const issueRequest = useRef(0);

  const loadStatus = useCallback(async (quiet = false): Promise<StatusResult> => {
    const id = ++statusRequest.current;
    if (!quiet) setView({ kind: "loading" });
    try {
      const status = await getWhatsAppLinkStatus();
      if (id !== statusRequest.current) return "superseded";
      const next: View = !status.available ? { kind: "unavailable" } : status.linked ? { kind: "linked" } : { kind: "ready" };
      // Un código vigente sigue en pantalla mientras el número aún no se vincula.
      setView((current) => (quiet && current.kind === "code" && next.kind === "ready" ? current : next));
      return next.kind;
    } catch {
      if (id !== statusRequest.current) return "superseded";
      if (!quiet) setView({ kind: "error" });
      return "failed";
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    return () => {
      statusRequest.current++;
      issueRequest.current++;
    };
  }, [loadStatus]);

  const showingCode = view.kind === "code";
  useEffect(() => {
    if (!showingCode) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    // Al volver de WhatsApp se comprueba si el bot ya vinculó el número. En
    // nativo también se escucha `resume`; en web basta `visibilitychange`.
    const onVisible = () => { if (document.visibilityState === "visible") void loadStatus(true); };
    document.addEventListener("visibilitychange", onVisible);
    const resume = Capacitor.isNativePlatform()
      ? App.addListener("resume", () => { void loadStatus(true); })
      : null;
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void resume?.then((handle) => handle.remove());
    };
  }, [showingCode, loadStatus]);

  const issue = async () => {
    if (busy) return;
    setBusy(true);
    const id = ++issueRequest.current;
    try {
      const code = await issueWhatsAppLinkCode();
      if (id !== issueRequest.current) return;
      const receivedAt = Date.now();
      setNow(receivedAt);
      setView({ kind: "code", code, deadline: localDeadline(code, receivedAt) });
    } catch (err) {
      if (id !== issueRequest.current) return;
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === "already_linked") setView({ kind: "linked" });
      else if (code === "patient_inactive") setView({ kind: "inactive" });
      else if (code === "whatsapp_unavailable") setView({ kind: "unavailable" });
      else showToast(t("No se pudo generar el código. Inténtalo de nuevo."), "err");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(t("Código copiado"), "ok");
    } catch {
      showToast(t("No se pudo copiar. Mantén presionado el código para copiarlo."), "err");
    }
  };

  const openWhatsApp = async (text?: string) => {
    const url = whatsAppChatUrl(text);
    if (!url) return;
    try {
      // En nativo, Capacitor entrega al sistema la navegación a un dominio
      // externo, y el enlace universal abre WhatsApp directamente. El navegador
      // integrado (Browser) mostraría la página web de wa.me.
      if (Capacitor.isNativePlatform()) window.location.assign(url);
      else await Browser.open({ url });
    } catch {
      showToast(t("No se pudo abrir WhatsApp. Copia el código y envíalo tú."), "err");
    }
  };

  const checkLinked = async () => {
    setBusy(true);
    try {
      const result = await loadStatus(true);
      if (result === "ready") showToast(t("Aún no vemos tu número vinculado. Envía el código e inténtalo de nuevo."), "warn");
      else if (result === "failed") showToast(t("No se pudo comprobar. Inténtalo de nuevo."), "err");
    } finally {
      setBusy(false);
    }
  };

  const left = view.kind === "code" ? remainingSeconds(view.deadline, now) : 0;
  const chatAvailable = whatsAppChatUrl() !== null;

  return (
    <IonModal
      className="wa-link-sheet"
      isOpen={open}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      handle
      aria-labelledby={titleId}
      onDidDismiss={onClose}
      enterAnimation={(base, options) => wellnessSheetAnimation(base, true, options?.currentBreakpoint)}
      leaveAnimation={(base, options) => wellnessSheetAnimation(base, false, options?.currentBreakpoint)}
    >
      {/* Hoja de altura automática (patrón de Ionic): sin IonContent, que no tiene altura propia. */}
      <div className="wa-link-scroll">
        <div className="wa-link-body">
          <div className="wa-link-top">
            <span className="wa-link-mark" aria-hidden="true">
              <IonIcon icon={logoWhatsapp} />
            </span>
            <IonButton fill="clear" aria-label={t("Cerrar")} onClick={() => setOpen(false)}>
              <IonIcon slot="icon-only" icon={closeOutline} />
            </IonButton>
          </div>
          <p className="wa-link-kicker">{t("WHATSAPP")}</p>
          <h2 id={titleId}>{t("Habla con Vita por WhatsApp")}</h2>

          {view.kind === "loading" && (
            <div className="wa-link-state" role="status">
              <IonSpinner name="crescent" />
              <p>{t("Revisando tu WhatsApp…")}</p>
            </div>
          )}

          {view.kind === "error" && (
            <div className="wa-link-state" role="alert">
              <IonIcon className="wa-link-state-icon" icon={alertCircleOutline} aria-hidden="true" />
              <p>{t("No pudimos revisar tu WhatsApp. Revisa tu conexión e inténtalo de nuevo.")}</p>
              <IonButton expand="block" className="wa-link-primary" onClick={() => void loadStatus()}>
                <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
                {t("Reintentar")}
              </IonButton>
            </div>
          )}

          {view.kind === "unavailable" && (
            <div className="wa-link-state">
              <p>{t("WhatsApp no está disponible por ahora. Puedes seguir hablando con Vita aquí en la app.")}</p>
            </div>
          )}

          {view.kind === "inactive" && (
            <div className="wa-link-state" role="alert">
              <IonIcon className="wa-link-state-icon" icon={alertCircleOutline} aria-hidden="true" />
              <p>{t("Tu perfil no está activo en el programa, así que no podemos vincular WhatsApp. Escríbenos a soporte para revisarlo.")}</p>
            </div>
          )}

          {view.kind === "linked" && (
            <div className="wa-link-state wa-link-done" role="status">
              <IonIcon className="wa-link-state-icon" icon={checkmarkCircle} aria-hidden="true" />
              <p className="wa-link-lead">{t("Tu WhatsApp está vinculado")}</p>
              <p>{t("Escríbele a Vita cuando quieras desde ese número.")}</p>
              {chatAvailable && (
                <IonButton expand="block" className="wa-link-primary" onClick={() => void openWhatsApp()}>
                  <IonIcon slot="start" icon={logoWhatsapp} aria-hidden="true" />
                  {t("Abrir WhatsApp")}
                </IonButton>
              )}
            </div>
          )}

          {view.kind === "ready" && (
            <>
              <p className="wa-link-intro">{t("Vincula tu número con un código. No necesitas tu documento ni contraseña.")}</p>
              <ol className="wa-link-steps">
                {STEPS.map((step, index) => (
                  <li key={step}>
                    <span aria-hidden="true">{index + 1}</span>
                    {t(step)}
                  </li>
                ))}
              </ol>
              <IonButton expand="block" className="wa-link-primary" disabled={busy} onClick={() => void issue()}>
                {busy ? <IonSpinner name="crescent" /> : t("Generar código")}
              </IonButton>
            </>
          )}

          {view.kind === "code" && (
            <>
              <div className={"wa-link-code" + (left === 0 ? " expired" : "")}>
                <span className="wa-link-code-label">{t("Tu código")}</span>
                <strong aria-label={view.code.code.split("").join(" ")}>{view.code.code}</strong>
                {/* La cuenta regresiva no se anuncia cada segundo; solo el vencimiento. */}
                {left > 0 ? (
                  <span className="wa-link-code-meta">
                    {t("Vence en {time} · sirve una sola vez", { time: clock(left) })}
                  </span>
                ) : (
                  <span className="wa-link-code-meta" role="alert">
                    {t("Este código venció. Genera otro.")}
                  </span>
                )}
              </div>
              {left > 0 ? (
                <>
                  {chatAvailable && (
                    <IonButton expand="block" className="wa-link-primary" onClick={() => void openWhatsApp(view.code.code)}>
                      <IonIcon slot="start" icon={logoWhatsapp} aria-hidden="true" />
                      {t("Enviar por WhatsApp")}
                    </IonButton>
                  )}
                  <IonButton
                    expand="block"
                    fill={chatAvailable ? "outline" : "solid"}
                    className={chatAvailable ? "wa-link-secondary" : "wa-link-primary"}
                    onClick={() => void copy(view.code.code)}
                  >
                    <IonIcon slot="start" icon={copyOutline} aria-hidden="true" />
                    {t("Copiar código")}
                  </IonButton>
                  <IonButton expand="block" fill="clear" className="wa-link-check" disabled={busy} onClick={() => void checkLinked()}>
                    {t("Ya lo envié")}
                  </IonButton>
                </>
              ) : (
                <IonButton expand="block" className="wa-link-primary" disabled={busy} onClick={() => void issue()}>
                  <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
                  {t("Generar otro código")}
                </IonButton>
              )}
              <small className="wa-link-note">
                {t("Envíalo desde el WhatsApp que quieres vincular. Nunca te pediremos tu contraseña por WhatsApp.")}
              </small>
            </>
          )}
        </div>
      </div>
    </IonModal>
  );
}
