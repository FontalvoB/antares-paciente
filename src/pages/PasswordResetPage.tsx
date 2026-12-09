import { useEffect, useRef, useState, type CSSProperties } from "react";
import { IonButton, IonIcon, IonInput } from "@ionic/react";
import {
  alertCircleOutline,
  arrowForward,
  checkmarkCircle,
  ellipseOutline,
  eye,
  eyeOff,
  linkOutline,
  lockClosedOutline,
  shieldCheckmarkOutline,
} from "ionicons/icons";
import { useI18n } from "../i18n/I18nContext";
import { LanguageToggle } from "../components/LanguageToggle";
import { AuthSubmitButton } from "../components/AuthSubmitButton";
import { BrandWordmark } from "../components/BrandWordmark";
import { EmailRecoveryForm } from "../components/EmailRecoveryForm";
import { confirmPasswordReset, HttpStatusError } from "../utils/authApi";
import type { PasswordResetArrival } from "../features/auth/password-reset-link";
import "./password-reset.css";

/**
 * AWA-110: pantalla nativa para crear una contraseña nueva desde el enlace del
 * correo. El usuario y el token viven solo en el estado de React (nunca en
 * storage ni en la URL) y se descartan al cerrar, al terminar o con un enlace
 * nuevo (App la remonta por `arrival.id`, lo que aborta cualquier envío viejo).
 * No inicia sesión ni toca la sesión abierta: solo ofrece volver a ingresar.
 */

type Phase = "form" | "invalid" | "request" | "done";
type ResetError = "password" | "mismatch" | "rate" | "unavailable" | "network";

const ERROR_COPY: Record<ResetError, string> = {
  password: "La contraseña no cumple los requisitos.",
  mismatch: "Las contraseñas no coinciden.",
  rate: "Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  unavailable:
    "El cambio de contraseña no está disponible en este momento. Inténtalo más tarde.",
  network: "No pudimos cambiar tu contraseña. Revisa tu conexión e inténtalo de nuevo.",
};

const PASSWORD_RULES = [
  { key: "length", label: "8 caracteres o más", test: (v: string) => v.length >= 8 },
  { key: "upper", label: "Una mayúscula", test: (v: string) => /\p{Lu}/u.test(v) },
  { key: "lower", label: "Una minúscula", test: (v: string) => /\p{Ll}/u.test(v) },
  { key: "digit", label: "Un número", test: (v: string) => /\d/.test(v) },
  { key: "symbol", label: "Un símbolo (!, #, $)", test: (v: string) => /[\p{P}\p{S}]/u.test(v) },
] as const;

/** Traduce la respuesta del Auth sin exponer su mensaje crudo. */
function classify(error: unknown): ResetError | "invalid" {
  if (error instanceof HttpStatusError) {
    if (error.code === "password_policy") return "password";
    if (error.code === "invalid_reset_link") return "invalid";
    if (error.code === "password_reset_unavailable" || error.status === 503) return "unavailable";
    if (error.status === 429) return "rate";
    if ([400, 404, 410].includes(error.status)) return "invalid";
  }
  return "network";
}

interface Props {
  arrival: PasswordResetArrival;
  /** Hay una sesión abierta en la app (puede ser de otra cuenta). */
  signedIn: boolean;
  /** Cierra la pantalla y descarta el enlace; la app sigue donde estaba. */
  onClose: () => void;
  /** Con sesión abierta: la cierra a propósito para ingresar con la clave nueva. */
  onSignOut: () => void;
  /** Olvida el usuario y el token en cuanto ya no sirven (usado o rechazado). */
  onCredentialsSpent?: () => void;
}

export function PasswordResetPage({
  arrival,
  signedIn,
  onClose,
  onSignOut,
  onCredentialsSpent,
}: Props) {
  const { t, setLang } = useI18n();
  // El hook es la única copia del enlace. Al descartarlo se conserva la fase,
  // no las credenciales de recuperación.
  const credentials = arrival.credentials;
  const [phase, setPhase] = useState<Phase>(credentials ? "form" : "invalid");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ResetError | null>(null);
  const action = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (arrival.language) setLang(arrival.language);
  }, [arrival.language, setLang]);

  // Un enlace nuevo o cerrar la pantalla descarta cualquier respuesta pendiente.
  useEffect(() => () => action.current?.abort(), []);

  useEffect(() => {
    scroll.current?.scrollTo?.({ top: 0 });
    title.current?.focus();
  }, [phase]);

  const forget = () => {
    setPassword("");
    setConfirm("");
    setShowPwd(false);
    onCredentialsSpent?.();
  };

  const passwordOk = PASSWORD_RULES.every((rule) => rule.test(password));

  async function submit() {
    if (!credentials || phase !== "form" || busy || action.current) return;
    if (!passwordOk) return setError("password");
    if (password !== confirm) return setError("mismatch");
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset({ ...credentials, newPassword: password }, controller.signal);
      if (controller.signal.aborted) return;
      forget();
      setPhase("done");
    } catch (failure) {
      if (controller.signal.aborted) return;
      const reason = classify(failure);
      if (reason === "invalid") {
        forget();
        setPhase("invalid");
      } else {
        setError(reason);
      }
    } finally {
      if (action.current === controller) action.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const alert = error && (
    <div className="auth-alert" role="alert" id="reset-error">
      <IonIcon icon={alertCircleOutline} aria-hidden="true" />
      <span>{t(ERROR_COPY[error])}</span>
    </div>
  );
  const fieldError = (field: "password" | "mismatch") => error === field;

  let body;
  if (phase === "request") {
    body = <EmailRecoveryForm initialEmail="" onBack={onClose} />;
  } else if (phase === "invalid") {
    body = (
      <section className="pwreset-status" aria-labelledby="reset-title">
        <IonIcon className="pwreset-status-icon is-warn" icon={linkOutline} aria-hidden="true" />
        <h1 id="reset-title" ref={title} tabIndex={-1} className="auth-head-title">
          {t("Este enlace ya no es válido")}
        </h1>
        <p className="auth-head-sub">
          {t("El enlace para cambiar tu contraseña venció, ya se usó o está incompleto. Pide uno nuevo y ábrelo desde el correo más reciente.")}
        </p>
        <AuthSubmitButton
          label={t("Pedir un enlace nuevo")}
          busyLabel={t("Pedir un enlace nuevo")}
          busy={false}
          icon={arrowForward}
          onAct={() => setPhase("request")}
        />
        <IonButton type="button" fill="clear" className="auth-link-btn" onClick={onClose}>
          {signedIn ? t("Volver a la app") : t("Volver al inicio de sesión")}
        </IonButton>
      </section>
    );
  } else if (phase === "done") {
    body = (
      <section className="pwreset-status" aria-labelledby="reset-title">
        <IonIcon className="pwreset-status-icon is-ok" icon={shieldCheckmarkOutline} aria-hidden="true" />
        <h1 id="reset-title" ref={title} tabIndex={-1} className="auth-head-title">
          {t("Tu contraseña está lista")}
        </h1>
        <p className="auth-head-sub" role="status">
          {signedIn
            ? t("Ya puedes usar tu contraseña nueva. Tu sesión actual sigue abierta: si quieres ingresar con la contraseña nueva, cierra sesión primero.")
            : t("Ya puedes iniciar sesión con tu correo y tu contraseña nueva.")}
        </p>
        {signedIn ? (
          <>
            <AuthSubmitButton
              label={t("Cerrar sesión e ingresar de nuevo")}
              busyLabel={t("Cerrar sesión e ingresar de nuevo")}
              busy={false}
              icon={arrowForward}
              onAct={onSignOut}
            />
            <IonButton type="button" fill="clear" className="auth-link-btn" onClick={onClose}>
              {t("Seguir en la app")}
            </IonButton>
          </>
        ) : (
          <AuthSubmitButton
            label={t("Ir a iniciar sesión")}
            busyLabel={t("Ir a iniciar sesión")}
            busy={false}
            icon={arrowForward}
            onAct={onClose}
          />
        )}
      </section>
    );
  } else {
    body = (
      <>
        <header className="auth-head pwreset-head">
          <div>
            <h1 id="reset-title" ref={title} tabIndex={-1} className="auth-head-title">
              {t("Crea una contraseña nueva")}
            </h1>
            <p className="auth-head-sub">
              {t("Elige una contraseña que no uses en otros sitios. El enlace solo funciona una vez.")}
            </p>
          </div>
        </header>
        <form
          className="auth-form"
          aria-labelledby="reset-title"
          aria-busy={busy}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="auth-field">
            <label id="reset-password-label" htmlFor="reset-password">{t("Nueva contraseña")}</label>
            <IonInput
              id="reset-password"
              aria-labelledby="reset-password-label"
              className="auth-input auth-input-icon"
              type={showPwd ? "text" : "password"}
              autocomplete="new-password"
              autocapitalize="off"
              spellcheck={false}
              enterkeyhint="next"
              maxlength={128}
              required
              readonly={busy}
              style={{ "--padding-end": "48px" } as CSSProperties}
              aria-invalid={fieldError("password") || undefined}
              aria-describedby={fieldError("password") ? "reset-error reset-reqs" : "reset-reqs"}
              value={password}
              onIonInput={(event) => {
                setPassword(event.detail.value ?? "");
                setError(null);
              }}
            >
              <IonIcon slot="start" icon={lockClosedOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
            <IonButton
              type="button"
              fill="clear"
              className="auth-eye"
              aria-label={showPwd ? t("Ocultar contraseña") : t("Mostrar contraseña")}
              onClick={() => setShowPwd((v) => !v)}
            >
              <IonIcon icon={showPwd ? eyeOff : eye} aria-hidden="true" />
            </IonButton>
          </div>

          <ul className="auth-reqs" id="reset-reqs">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(password);
              return (
                <li key={rule.key} className={met ? "ok" : ""}>
                  <IonIcon icon={met ? checkmarkCircle : ellipseOutline} aria-hidden="true" />
                  <span>
                    {met
                      ? t("{requirement} · Cumplido", { requirement: t(rule.label) })
                      : t(rule.label)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="auth-field">
            <label id="reset-confirm-label" htmlFor="reset-confirm">{t("Confirmar contraseña")}</label>
            <IonInput
              id="reset-confirm"
              aria-labelledby="reset-confirm-label"
              className="auth-input auth-input-icon"
              type={showPwd ? "text" : "password"}
              autocomplete="new-password"
              autocapitalize="off"
              spellcheck={false}
              enterkeyhint="done"
              maxlength={128}
              required
              readonly={busy}
              aria-invalid={fieldError("mismatch") || undefined}
              aria-describedby={fieldError("mismatch") ? "reset-error" : undefined}
              value={confirm}
              onIonInput={(event) => {
                setConfirm(event.detail.value ?? "");
                setError(null);
              }}
            >
              <IonIcon slot="start" icon={lockClosedOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
          </div>

          {alert}

          <AuthSubmitButton
            type="submit"
            label={t("Guardar contraseña")}
            busyLabel={t("Guardando contraseña…")}
            busy={busy}
            disabled={!password || !confirm}
            icon={arrowForward}
          />
          <IonButton type="button" fill="clear" className="auth-link-btn" onClick={onClose}>
            {t("Cancelar")}
          </IonButton>
        </form>
      </>
    );
  }

  return (
    <div className="screen auth auth-kb pwreset">
      <div className="auth-lang">
        <LanguageToggle />
      </div>
      <div className="auth-scroll" ref={scroll}>
        <BrandWordmark className="auth-logo" />
        <main className="auth-body">{body}</main>
      </div>
    </div>
  );
}
