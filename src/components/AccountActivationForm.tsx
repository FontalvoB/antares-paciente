import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { IonButton, IonIcon, IonInput } from "@ionic/react";
import {
  alertCircleOutline,
  arrowBackOutline,
  arrowForward,
  checkmarkCircle,
  checkmarkCircleOutline,
  ellipseOutline,
  eye,
  eyeOff,
  keyOutline,
  lockClosedOutline,
  mailOpenOutline,
  mailOutline,
  personOutline,
} from "ionicons/icons";
import { useI18n } from "../i18n/I18nContext";
import { ApiError } from "../utils/apiClient";
import { authenticateEmail, persistAccessToken } from "../utils/authApi";
import {
  ACTIVATION_CODE_PATTERN,
  checkPaidAccountActivation,
  completeManualActivation,
  formatActivationCode,
} from "../features/wellness/activation/paid-welcome-api";
import { AuthSubmitButton } from "./AuthSubmitButton";

interface Props {
  initialEmail: string;
  onBack: () => void;
  /** Vuelve al inicio de sesión normal con el correo escrito. */
  onSignIn: (email: string) => void;
  /** Cuenta ya registrada: abre la recuperación con el correo escrito. */
  onForgotPassword: (email: string) => void;
  /**
   * AWA-110: la cuenta recién creada inicia sesión sin volver a pedir la
   * contraseña. Sin este callback, o si el inicio falla, se muestra «Tu cuenta
   * está lista» para entrar desde el inicio de sesión.
   */
  onSignedIn?: (email: string) => void;
}

type Phase = "email" | "details" | "no-code" | "done";

type ActivationError =
  | "invalid"
  | "registered"
  | "not-found"
  | "rate-limited"
  | "unavailable"
  | "code-format"
  | "code"
  | "details"
  | "password"
  | "mismatch"
  | "check-generic"
  | "complete-generic";

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERROR_COPY: Record<ActivationError, string> = {
  invalid: "Revisa el correo: no parece una dirección válida.",
  // AWA-110: con una cuenta existente, el código de compra no puede vincular
  // la membresía (el Auth no tiene canje por código con sesión). El enlace del
  // correo de bienvenida sí: pide iniciar sesión y canjea la compra.
  registered:
    "Este correo ya tiene una cuenta. Para sumar una compra nueva, abre su correo de bienvenida y toca el botón. Si ya está activa, inicia sesión.",
  "not-found":
    "No encontramos una membresía pagada activa con este correo. Usa el mismo correo con el que compraste tu membresía.",
  "rate-limited":
    "Hiciste demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.",
  unavailable:
    "La activación no está disponible en este momento. Inténtalo más tarde.",
  "code-format":
    "Escribe el código de 8 caracteres de tu compra, por ejemplo ABCD-1234.",
  code: "El código no es válido o ya venció. Revisa el código de tu compra e inténtalo de nuevo.",
  details: "Completa tu nombre y tu apellido.",
  password: "La contraseña no cumple los requisitos.",
  mismatch: "Las contraseñas no coinciden.",
  "check-generic":
    "No pudimos comprobar tu correo. Revisa tu conexión e inténtalo de nuevo.",
  "complete-generic":
    "No pudimos crear tu cuenta. Revisa tu conexión e inténtalo de nuevo.",
};

/** Errores que se corrigen en un campo concreto del formulario de alta. */
const FIELD_ERRORS: Partial<Record<ActivationError, string>> = {
  "code-format": "activation-code",
  code: "activation-code",
  details: "activation-first-name",
  password: "activation-password",
  mismatch: "activation-confirm",
};

function classify(error: unknown, phase: "check" | "complete"): ActivationError {
  const generic = phase === "check" ? "check-generic" : "complete-generic";
  if (!(error instanceof ApiError)) return generic;
  switch (error.code) {
    case "invalid_activation_email":
      return "invalid";
    case "activation_already_registered":
      return "registered";
    case "activation_paid_membership_not_found":
      return "not-found";
    case "activation_rate_limited":
      return "rate-limited";
    case "activation_unavailable":
      return "unavailable";
    case "invalid_activation_code":
      return "code";
    case "password_policy":
      return "password";
    case "invalid_contact_details":
      return "details";
  }
  if (error.status === 404) return "not-found";
  if (error.status === 409) return "registered";
  if (error.status === 429) return "rate-limited";
  if (error.status === 503) return "unavailable";
  return generic;
}

const PASSWORD_RULES = [
  { key: "length", label: "8 caracteres o más", test: (v: string) => v.length >= 8 },
  { key: "upper", label: "Una mayúscula", test: (v: string) => /\p{Lu}/u.test(v) },
  { key: "lower", label: "Una minúscula", test: (v: string) => /\p{Ll}/u.test(v) },
  { key: "digit", label: "Un número", test: (v: string) => /\d/.test(v) },
  { key: "symbol", label: "Un símbolo (!, #, $)", test: (v: string) => /[\p{P}\p{S}]/u.test(v) },
] as const;

/** Enfoca un IonInput (setFocus llega al input nativo) o un input simple. */
function focusInput(el: HTMLIonInputElement | HTMLElement | null) {
  if (!el) return;
  if ("setFocus" in el && typeof el.setFocus === "function") void el.setFocus();
  else el.focus();
}

/** Enter de un teclado físico o «Siguiente» del teclado móvil, sin IME activo. */
function isPlainEnter(event: KeyboardEvent) {
  return (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.nativeEvent.isComposing &&
    event.keyCode !== 229
  );
}

/**
 * Activación de una cuenta comprada sin correo intermedio: el paciente escribe
 * el correo de su compra; si la membresía pagada está activa y sin cuenta, en
 * la misma pantalla completa nombre, contraseña y el código de un solo uso de
 * su compra. Al terminar inicia sesión por el acceso normal, que conserva el
 * onboarding pendiente.
 */
export function AccountActivationForm({
  initialEmail,
  onBack,
  onSignIn,
  onForgotPassword,
  onSignedIn,
}: Props) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>("email");
  const [email, setEmail] = useState(initialEmail);
  const [eligibleEmail, setEligibleEmail] = useState("");
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  // La lista de requisitos solo acompaña a «Nueva contraseña» mientras se edita
  // (campo u ojo enfocados); al pasar a confirmar se oculta sin dejar hueco.
  const [editingPwd, setEditingPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActivationError | null>(null);
  const emailRef = useRef<HTMLIonInputElement | null>(null);
  const confirmRef = useRef<HTMLIonInputElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (phase !== "email") headingRef.current?.focus();
  }, [phase]);

  const clearError = () => setError(null);

  async function run(
    kind: "check" | "complete",
    operation: (signal: AbortSignal) => Promise<void>,
  ) {
    if (busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      await operation(controller.signal);
    } catch (err) {
      if (controller.signal.aborted) return;
      const reason = classify(err, kind);
      setError(reason);
      if (reason === "invalid") void emailRef.current?.setFocus?.();
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function checkEmail() {
    const value = email.trim();
    if (!value || busy) return;
    if (!EMAIL_SHAPE.test(value)) {
      setError("invalid");
      void emailRef.current?.setFocus?.();
      return;
    }
    void run("check", async (signal) => {
      const result = await checkPaidAccountActivation(value, signal);
      if (signal.aborted) return;
      setEligibleEmail(value);
      setPhase(result.codeAvailable ? "details" : "no-code");
    });
  }

  const passwordOk = PASSWORD_RULES.every((rule) => rule.test(password));

  function completeAccount() {
    if (busy) return;
    const formatted = formatActivationCode(code);
    let problem: ActivationError | null = null;
    if (!firstName.trim() || !lastName.trim()) problem = "details";
    else if (!ACTIVATION_CODE_PATTERN.test(formatted)) problem = "code-format";
    else if (!passwordOk) problem = "password";
    else if (password !== confirm) problem = "mismatch";
    if (problem) {
      setError(problem);
      return;
    }
    void run("complete", async (signal) => {
      await completeManualActivation(
        { email: eligibleEmail, code: formatted, firstName, lastName, password },
        signal,
      );
      if (signal.aborted) return;
      if (onSignedIn) {
        try {
          const session = await authenticateEmail(eligibleEmail, password, true, signal);
          if (signal.aborted) return;
          persistAccessToken(session.accessToken);
          onSignedIn(eligibleEmail);
          return;
        } catch {
          // La cuenta ya existe: el inicio de sesión normal sigue disponible.
          if (signal.aborted) return;
        }
      }
      setPassword("");
      setConfirm("");
      setPhase("done");
    });
  }

  const changeEmail = () => {
    setPhase("email");
    setCode("");
    setPassword("");
    setConfirm("");
    setError(null);
  };

  const alert = error && (
    <div id="activation-error" className="auth-alert" role="alert">
      <IonIcon icon={alertCircleOutline} aria-hidden="true" />
      <span>{t(ERROR_COPY[error])}</span>
    </div>
  );

  const registeredOptions = error === "registered" && (
    <div className="auth-options">
      <IonButton
        type="button"
        fill="clear"
        className="auth-link-btn"
        onClick={() => onSignIn(eligibleEmail || email.trim())}
      >
        {t("Iniciar sesión")}
      </IonButton>
      <IonButton
        type="button"
        fill="clear"
        className="auth-link-btn"
        onClick={() => onForgotPassword(eligibleEmail || email.trim())}
      >
        {t("¿Olvidaste tu contraseña?")}
      </IonButton>
    </div>
  );

  const invalidFor = (field: string) =>
    error && FIELD_ERRORS[error] === field ? "true" : undefined;
  const describedFor = (field: string) =>
    error && FIELD_ERRORS[error] === field ? "activation-error" : undefined;

  if (phase === "done") {
    return (
      <>
        <header className="auth-head">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="auth-head-title">
              {t("Tu cuenta está lista")}
            </h1>
            <p className="auth-head-sub" role="status">
              {t("Inicia sesión con {email} y la contraseña que acabas de crear.", {
                email: eligibleEmail,
              })}
            </p>
          </div>
        </header>
        <div className="auth-form">
          <div className="auth-note">
            <IonIcon icon={checkmarkCircleOutline} aria-hidden="true" />
            <span>
              {t(
                "Al entrar te pediremos completar tu perfil para empezar tu membresía.",
              )}
            </span>
          </div>
          <AuthSubmitButton
            type="button"
            label={t("Iniciar sesión")}
            busyLabel={t("Iniciar sesión")}
            busy={false}
            icon={arrowForward}
            onAct={() => onSignIn(eligibleEmail)}
          />
        </div>
      </>
    );
  }

  if (phase === "no-code") {
    return (
      <>
        <header className="auth-head">
          <button
            type="button"
            className="auth-back"
            onClick={changeEmail}
            aria-label={t("Volver")}
          >
            <IonIcon icon={arrowBackOutline} />
          </button>
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="auth-head-title">
              {t("Activa tu cuenta desde tu correo de bienvenida")}
            </h1>
            <p className="auth-head-sub" role="status">
              {t(
                "La compra de {email} no tiene código de activación. Abre el correo de bienvenida de tu membresía y toca su botón para crear tu cuenta.",
                { email: eligibleEmail },
              )}
            </p>
          </div>
        </header>
        <div className="auth-form">
          <div className="auth-note">
            <IonIcon icon={mailOpenOutline} aria-hidden="true" />
            <span>
              {t(
                "Si no encuentras ese correo, revisa spam o promociones, o pide ayuda a soporte con el correo de tu compra.",
              )}
            </span>
          </div>
          <IonButton
            type="button"
            fill="clear"
            className="auth-link-btn"
            onClick={changeEmail}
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

  if (phase === "details") {
    return (
      <>
        <header className="auth-head">
          <button
            type="button"
            className="auth-back"
            onClick={changeEmail}
            disabled={busy}
            aria-label={t("Volver")}
          >
            <IonIcon icon={arrowBackOutline} />
          </button>
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="auth-head-title">
              {t("Crea tu cuenta")}
            </h1>
            <p className="auth-head-sub">
              {t(
                "Completa tus datos e ingresa el código de tu compra.",
              )}
            </p>
          </div>
        </header>
        <form
          className="auth-form"
          aria-label={t("Crea tu cuenta")}
          aria-busy={busy}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            completeAccount();
          }}
        >
          <div className="auth-field">
            <label id="activation-fixed-email-label" htmlFor="activation-fixed-email">
              {t("Correo de tu membresía")}
            </label>
            <IonInput
              id="activation-fixed-email"
              aria-labelledby="activation-fixed-email-label"
              className="auth-input auth-input-icon"
              type="email"
              autocomplete="username"
              readonly
              value={eligibleEmail}
            >
              <IonIcon slot="start" icon={mailOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
          </div>

          <div className="auth-field">
            <label id="activation-first-name-label" htmlFor="activation-first-name">{t("Nombre")}</label>
            <IonInput
              id="activation-first-name"
              aria-labelledby="activation-first-name-label"
              className="auth-input auth-input-icon"
              type="text"
              autocomplete="given-name"
              autocapitalize="words"
              enterkeyhint="next"
              maxlength={100}
              required
              readonly={busy}
              aria-invalid={invalidFor("activation-first-name")}
              aria-describedby={describedFor("activation-first-name")}
              value={firstName}
              onIonInput={(event) => {
                setFirstName(event.detail.value ?? "");
                clearError();
              }}
            >
              <IonIcon slot="start" icon={personOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
          </div>

          <div className="auth-field">
            <label id="activation-last-name-label" htmlFor="activation-last-name">{t("Apellido")}</label>
            <IonInput
              id="activation-last-name"
              aria-labelledby="activation-last-name-label"
              className="auth-input auth-input-icon"
              type="text"
              autocomplete="family-name"
              autocapitalize="words"
              enterkeyhint="next"
              maxlength={100}
              required
              readonly={busy}
              aria-invalid={invalidFor("activation-first-name")}
              value={lastName}
              onIonInput={(event) => {
                setLastName(event.detail.value ?? "");
                clearError();
              }}
            >
              <IonIcon slot="start" icon={personOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
          </div>

          <div className="auth-field">
            <label id="activation-code-label" htmlFor="activation-code">{t("Código de activación")}</label>
            <IonInput
              id="activation-code"
              aria-labelledby="activation-code-label"
              className="auth-input auth-input-icon"
              type="text"
              inputmode="text"
              autocomplete="one-time-code"
              autocapitalize="characters"
              spellcheck={false}
              enterkeyhint="next"
              placeholder="XXXX-XXXX"
              maxlength={9}
              required
              readonly={busy}
              aria-invalid={invalidFor("activation-code")}
              aria-describedby={describedFor("activation-code") ?? "activation-code-hint"}
              value={code}
              onIonInput={(event) => {
                setCode(formatActivationCode(event.detail.value ?? ""));
                clearError();
              }}
            >
              <IonIcon slot="start" icon={keyOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
            <p id="activation-code-hint" className="auth-hint">
              {t("Lo encuentras en la confirmación de tu compra. Solo se puede usar una vez.")}
            </p>
          </div>

          <div
            className="auth-field"
            onFocus={() => setEditingPwd(true)}
            onBlur={(event) => {
              const next = event.relatedTarget as Node | null;
              if (!next || !event.currentTarget.contains(next)) setEditingPwd(false);
            }}
          >
            <label id="activation-password-label" htmlFor="activation-password">{t("Nueva contraseña")}</label>
            <IonInput
              id="activation-password"
              aria-labelledby="activation-password-label"
              className="auth-input auth-input-icon"
              type={showPwd ? "text" : "password"}
              autocomplete="new-password"
              enterkeyhint="next"
              maxlength={128}
              required
              readonly={busy}
              style={{ "--padding-end": "48px" } as CSSProperties}
              aria-invalid={invalidFor("activation-password")}
              aria-describedby={describedFor("activation-password") ?? "activation-reqs"}
              value={password}
              onIonInput={(event) => {
                setPassword(event.detail.value ?? "");
                clearError();
              }}
              onKeyDown={(event: KeyboardEvent<HTMLIonInputElement>) => {
                // «Siguiente»: pasa a confirmar sin enviar el formulario.
                if (!isPlainEnter(event)) return;
                event.preventDefault();
                focusInput(confirmRef.current);
              }}
            >
              <IonIcon slot="start" icon={lockClosedOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
            <IonButton
              type="button"
              fill="clear"
              className="auth-eye"
              aria-label={showPwd ? t("Ocultar contraseña") : t("Mostrar contraseña")}
              // Tocar el ojo no saca el foco del campo ni cierra el teclado.
              onMouseDown={(event: MouseEvent) => event.preventDefault()}
              onClick={() => setShowPwd((v) => !v)}
            >
              <IonIcon icon={showPwd ? eyeOff : eye} />
            </IonButton>
          </div>

          <ul
            className="auth-reqs"
            id="activation-reqs"
            hidden={!editingPwd && error !== "password"}
          >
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
            <label id="activation-confirm-label" htmlFor="activation-confirm">{t("Confirmar contraseña")}</label>
            <IonInput
              ref={confirmRef}
              id="activation-confirm"
              aria-labelledby="activation-confirm-label"
              className="auth-input auth-input-icon"
              type={showPwd ? "text" : "password"}
              autocomplete="new-password"
              enterkeyhint="done"
              maxlength={128}
              required
              readonly={busy}
              aria-invalid={invalidFor("activation-confirm")}
              aria-describedby={describedFor("activation-confirm")}
              value={confirm}
              onIonInput={(event) => {
                setConfirm(event.detail.value ?? "");
                clearError();
              }}
              onIonFocus={() => {
                // La lista se pliega al salir de «Nueva contraseña»: tras ese
                // reflujo, mantener visible el campo en pantallas pequeñas.
                requestAnimationFrame(() => {
                  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                  confirmRef.current?.scrollIntoView?.({
                    block: "nearest",
                    behavior: reduce ? "auto" : "smooth",
                  });
                });
              }}
            >
              <IonIcon slot="start" icon={lockClosedOutline} className="auth-input-ico" aria-hidden="true" />
            </IonInput>
          </div>

          {alert}
          {registeredOptions}

          <AuthSubmitButton
            type="submit"
            label={t("Crear cuenta")}
            busyLabel={t("Creando cuenta…")}
            busy={busy}
            icon={arrowForward}
          />
          <IonButton
            type="button"
            fill="clear"
            className="auth-link-btn"
            disabled={busy}
            onClick={changeEmail}
          >
            {t("Usar otro correo")}
          </IonButton>
        </form>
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
            {t("Ingresa el correo que usaste para comprar tu membresía.")}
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
          checkEmail();
        }}
      >
        <div className="auth-field">
          <label id="activation-email-label" htmlFor="activation-email">
            {t("Correo electrónico")}
          </label>
          <IonInput
            ref={emailRef}
            id="activation-email"
            aria-labelledby="activation-email-label"
            aria-invalid={error === "invalid" ? "true" : undefined}
            aria-describedby={error ? "activation-error" : undefined}
            className="auth-input auth-input-icon"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder={t("nombre@example.com")}
            enterkeyhint="go"
            autocapitalize="off"
            spellcheck={false}
            required
            maxlength={256}
            readonly={busy}
            value={email}
            onIonInput={(event) => {
              setEmail(event.detail.value ?? "");
              clearError();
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

        {alert}
        {registeredOptions}

        <AuthSubmitButton
          type="submit"
          label={t("Continuar")}
          busyLabel={t("Comprobando…")}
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
