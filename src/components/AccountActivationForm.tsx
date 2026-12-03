import { useEffect, useRef, useState } from "react";
import { IonButton, IonIcon, IonInput } from "@ionic/react";
import {
  alertCircleOutline,
  arrowBackOutline,
  arrowForward,
  mailOpenOutline,
  mailOutline,
} from "ionicons/icons";
import { useI18n } from "../i18n/I18nContext";
import { ApiError } from "../utils/apiClient";
import { requestPaidAccountActivation } from "../features/wellness/activation/paid-welcome-api";
import { AuthSubmitButton } from "./AuthSubmitButton";

interface Props {
  initialEmail: string;
  onBack: () => void;
  /** Cuenta ya registrada: vuelve al login con el correo escrito. */
  onSignIn: (email: string) => void;
  /** Cuenta ya registrada: abre la recuperación con el correo escrito. */
  onForgotPassword: (email: string) => void;
}

type ActivationError =
  | "invalid"
  | "registered"
  | "not-found"
  | "in-progress"
  | "rate-limited"
  | "unavailable"
  | "generic";

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERROR_COPY: Record<ActivationError, string> = {
  invalid: "Revisa el correo: no parece una dirección válida.",
  registered:
    "Este correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.",
  "not-found":
    "No encontramos una membresía pagada activa con este correo. Usa el mismo correo con el que compraste tu membresía.",
  "in-progress":
    "Ya hay una activación en curso para este correo. Usa el enlace que te enviamos o espera unos minutos antes de pedir otro.",
  "rate-limited":
    "Hiciste demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.",
  unavailable:
    "La activación no está disponible en este momento. Inténtalo más tarde.",
  generic:
    "No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.",
};

function classify(error: unknown): ActivationError {
  if (!(error instanceof ApiError)) return "generic";
  switch (error.code) {
    case "invalid_activation_email":
      return "invalid";
    case "activation_already_registered":
      return "registered";
    case "activation_paid_membership_not_found":
      return "not-found";
    case "activation_in_progress":
      return "in-progress";
    case "activation_rate_limited":
      return "rate-limited";
    case "activation_unavailable":
      return "unavailable";
  }
  if (error.status === 429) return "rate-limited";
  if (error.status === 503) return "unavailable";
  return "generic";
}

/**
 * Activación de una cuenta comprada: el paciente escribe su correo y, si
 * tiene una membresía pagada activa sin cuenta, recibe un enlace seguro. La
 * configuración de la cuenta continúa desde ese enlace, nunca desde aquí.
 */
export function AccountActivationForm({
  initialEmail,
  onBack,
  onSignIn,
  onForgotPassword,
}: Props) {
  const { t } = useI18n();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActivationError | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const inputRef = useRef<HTMLIonInputElement | null>(null);
  const sentHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (sentTo) sentHeadingRef.current?.focus();
  }, [sentTo]);

  const focusEmail = () => {
    void inputRef.current?.setFocus?.();
  };

  async function submit() {
    if (busy) return;
    const value = email.trim();
    if (!value) return;
    if (!EMAIL_SHAPE.test(value)) {
      setError("invalid");
      focusEmail();
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      await requestPaidAccountActivation(value, controller.signal);
      if (controller.signal.aborted) return;
      setSentTo(value);
    } catch (err) {
      if (controller.signal.aborted) return;
      const kind = classify(err);
      setError(kind);
      if (kind === "invalid") focusEmail();
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const resetToForm = () => {
    setSentTo(null);
    setError(null);
  };

  if (sentTo) {
    return (
      <>
        <header className="auth-head">
          <div>
            <h1
              ref={sentHeadingRef}
              tabIndex={-1}
              className="auth-head-title"
            >
              {t("Revisa tu correo")}
            </h1>
            <p className="auth-head-sub" role="status">
              {t("Enviamos un enlace de activación a {email}.", {
                email: sentTo,
              })}
            </p>
          </div>
        </header>
        <div className="auth-form">
          <div className="auth-note">
            <IonIcon icon={mailOpenOutline} aria-hidden="true" />
            <span>
              {t(
                "Abre el enlace del correo para crear tu contraseña y terminar de activar tu cuenta. Si no lo ves, revisa tu carpeta de spam o promociones.",
              )}
            </span>
          </div>
          <IonButton
            type="button"
            fill="clear"
            className="auth-link-btn"
            onClick={resetToForm}
          >
            {t("Usar otro correo")}
          </IonButton>
          <IonButton
            type="button"
            fill="clear"
            className="auth-link-btn"
            onClick={onBack}
          >
            {t("Volver al inicio de sesión")}
          </IonButton>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="auth-head">
        <button
          type="button"
          className="auth-back"
          onClick={onBack}
          disabled={busy}
          aria-label={t("Volver")}
        >
          <IonIcon icon={arrowBackOutline} />
        </button>
        <div>
          <h1 className="auth-head-title">{t("Activa tu cuenta")}</h1>
          <p className="auth-head-sub">
            {t(
              "Escribe el correo con el que compraste tu membresía y te enviaremos un enlace seguro para crear tu contraseña.",
            )}
          </p>
        </div>
      </header>
      <form
        className="auth-form"
        aria-label={t("Activa tu cuenta")}
        aria-busy={busy}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="auth-field">
          <label id="activation-email-label" htmlFor="activation-email">
            {t("Correo electrónico")}
          </label>
          <IonInput
            ref={inputRef}
            id="activation-email"
            aria-labelledby="activation-email-label"
            aria-invalid={error === "invalid" ? "true" : undefined}
            aria-describedby={error ? "activation-error" : undefined}
            className="auth-input auth-input-icon"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder={t("nombre@example.com")}
            enterkeyhint="send"
            autocapitalize="off"
            spellcheck={false}
            required
            maxlength={256}
            readonly={busy}
            value={email}
            onIonInput={(event) => {
              setEmail(event.detail.value ?? "");
              setError(null);
            }}
          >
            <IonIcon
              slot="start"
              icon={mailOutline}
              className="auth-input-ico"
              aria-hidden="true"
            />
          </IonInput>
        </div>

        {error && (
          <div id="activation-error" className="auth-alert" role="alert">
            <IonIcon icon={alertCircleOutline} aria-hidden="true" />
            <span>{t(ERROR_COPY[error])}</span>
          </div>
        )}

        {error === "registered" && (
          <div className="auth-options">
            <IonButton
              type="button"
              fill="clear"
              className="auth-link-btn"
              onClick={() => onSignIn(email.trim())}
            >
              {t("Iniciar sesión")}
            </IonButton>
            <IonButton
              type="button"
              fill="clear"
              className="auth-link-btn"
              onClick={() => onForgotPassword(email.trim())}
            >
              {t("¿Olvidaste tu contraseña?")}
            </IonButton>
          </div>
        )}

        <AuthSubmitButton
          type="submit"
          label={t("Enviar enlace de activación")}
          busyLabel={t("Enviando enlace…")}
          busy={busy}
          disabled={!email.trim()}
          icon={arrowForward}
        />
      </form>
      <div className="auth-alt">
        <span>{t("¿Ya tienes contraseña?")}</span>
        <button
          type="button"
          className="auth-alt-link"
          disabled={busy}
          onClick={onBack}
        >
          {t("Iniciar sesión")}
        </button>
      </div>
    </>
  );
}
