import { Suspense, lazy, useRef, useState, type CSSProperties } from "react";
import {
  IonButton,
  IonCheckbox,
  IonIcon,
  IonInput,
  IonSpinner,
} from "@ionic/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  alertCircleOutline,
  arrowForward,
  chevronForwardOutline,
  eye,
  eyeOff,
  lockClosedOutline,
  mailOutline,
  personAddOutline,
} from "ionicons/icons";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n/I18nContext";
import { loginErrorMessage } from "../utils/loginError";
import { LanguageToggle } from "../components/LanguageToggle";
import { AuthSubmitButton } from "../components/AuthSubmitButton";
import { EmailRecoveryForm } from "../components/EmailRecoveryForm";
import { AccountActivationForm } from "../components/AccountActivationForm";
import { loginUser } from "../utils/authApi";
import { AuthBurbujaArt, AuthBurbujaBrand } from "../components/brand/AuthBurbujaBrand";
import type { LoginPearlField, LoginVitaPearlHandle } from "../components/brand/LoginVitaPearl";

type LoginMode = "login" | "activation" | "recovery" | "email-recovery";

/**
 * AWA-110: el acceso y la recuperación son solo por correo. La recuperación
 * heredada por número de identificación + código queda como compatibilidad
 * temporal y solo entra al bundle con `VITE_LEGACY_ID_RECOVERY=true`. La
 * condición va en línea (no en una constante importada) para que el bundler
 * descarte el import dinámico y no emita su chunk. En el corte: quitar la
 * variable, esta rama, `LegacyIdRecoveryForm` y `legacyIdRecoveryApi`.
 */
const LegacyIdRecoveryForm =
  import.meta.env.VITE_LEGACY_ID_RECOVERY === "true"
    ? lazy(() =>
        import("../components/LegacyIdRecoveryForm").then((m) => ({
          default: m.LegacyIdRecoveryForm,
        })),
      )
    : null;

/**
 * Vita con rostro en el héroe del acceso. Se carga aparte para no retrasar el
 * primer pintado: mientras llega se ve la Burbuja estática en la misma caja.
 */
const LoginVitaPearl = lazy(() =>
  import("../components/brand/LoginVitaPearl").then((m) => ({
    default: m.LoginVitaPearl,
  })),
);

/** Transición compartida por los paneles de modo/paso del acceso. */
const panelMotion = {
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
  transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const },
};

export function LoginPage() {
  const { finishLogin, showToast } = useApp();
  const i18n = useI18n();
  const { t } = i18n;
  const [mode, setMode] = useState<LoginMode>("login");

  // Login por correo y contraseña
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Vita reacciona al formulario sin cambiar su comportamiento.
  const pearl = useRef<LoginVitaPearlHandle>(null);
  const [pearlFocus, setPearlFocus] = useState<LoginPearlField | null>(null);
  const blurPearl = (field: LoginPearlField) =>
    setPearlFocus((current) => (current === field ? null : current));

  const submit = async () => {
    if (busy) return;
    const loginEmail = email.trim();
    setLoginError(null);
    if (!loginEmail || !pwd) {
      showToast(t("Ingresa tu correo electrónico y contraseña"), "warn");
      return;
    }
    setBusy(true);
    try {
      await loginUser(loginEmail, pwd, remember);
      // Acceso real recién confirmado: Vita lo celebra un instante antes de
      // cambiar de pantalla (0 ms si no se vería).
      const celebration = pearl.current?.celebrate() ?? 0;
      if (celebration) await new Promise((done) => setTimeout(done, celebration));
      setBusy(false);
      finishLogin({ email: loginEmail }, "app");
    } catch (e) {
      setBusy(false);
      const message = loginErrorMessage(e, i18n);
      setLoginError(message);
      pearl.current?.failed();
      showToast(message, "err");
    }
  };

  return (
    <div
      className={`screen auth auth-kb auth-perla${
        mode === "activation" ? " auth-activation" : ""
      }`}
    >
      {mode !== "activation" && (
        <div className="auth-lang">
          <LanguageToggle />
        </div>
      )}

      <div className="auth-scroll">
        {mode === "activation" ? (
          /* Activación: Burbuja, nombre e idioma comparten una sola fila
             (flex) para que no se solapen de 320 a 390 px. */
          <div className="auth-topbar">
            <AuthBurbujaBrand compact />
            <LanguageToggle />
          </div>
        ) : (
          <AuthBurbujaBrand
            compact={mode !== "login"}
            art={
              mode === "login" ? (
                <Suspense fallback={<AuthBurbujaArt />}>
                  <LoginVitaPearl ref={pearl} focus={pearlFocus} busy={busy} />
                </Suspense>
              ) : undefined
            }
          />
        )}

        <AnimatePresence mode="wait" initial={false}>
          {mode === "login" ? (
            <motion.div
              key="login"
              className="auth-body auth-body-login"
              {...panelMotion}
            >
              <div className="auth-hero">
                <h1 className="auth-title">
                  {t("Cuida tu salud,")}
                  <strong>{t("vive mejor")}</strong>
                </h1>
                <p className="auth-subtitle">
                  {t("Inicia sesión para continuar")}
                </p>
              </div>

              <form
                className="auth-form"
                aria-label={t("Iniciar sesión")}
                aria-busy={busy}
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <div className="auth-field">
                  <label id="login-email-label" htmlFor="login-email">
                    {t("Correo electrónico")}
                  </label>
                  <IonInput
                    id="login-email"
                    aria-labelledby="login-email-label"
                    className="auth-input auth-input-icon"
                    type="email"
                    inputmode="email"
                    autocomplete="username"
                    placeholder={t("nombre@example.com")}
                    autocapitalize="off"
                    spellcheck={false}
                    enterkeyhint="next"
                    value={email}
                    onIonFocus={() => setPearlFocus("email")}
                    onIonBlur={() => blurPearl("email")}
                    onIonInput={(e) => {
                      setEmail(e.detail.value ?? "");
                      setLoginError(null);
                      pearl.current?.typed("email");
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

                <div className="auth-field">
                  <label id="login-password-label" htmlFor="login-password">{t("Contraseña")}</label>
                  <IonInput
                    id="login-password"
                    aria-labelledby="login-password-label"
                    className="auth-input auth-input-icon"
                    type={showPwd ? "text" : "password"}
                    autocomplete="current-password"
                    enterkeyhint="done"
                    value={pwd}
                    placeholder={t("Tu contraseña actual")}
                    style={{ "--padding-end": "48px" } as CSSProperties}
                    onIonFocus={() => setPearlFocus("password")}
                    onIonBlur={() => blurPearl("password")}
                    onIonInput={(e) => {
                      setPwd(e.detail.value ?? "");
                      setLoginError(null);
                      pearl.current?.typed("password");
                    }}
                  >
                    <IonIcon
                      slot="start"
                      icon={lockClosedOutline}
                      className="auth-input-ico"
                      aria-hidden="true"
                    />
                  </IonInput>
                  <IonButton
                    type="button"
                    fill="clear"
                    className="auth-eye"
                    aria-label={
                      showPwd
                        ? t("Ocultar contraseña")
                        : t("Mostrar contraseña")
                    }
                    onClick={() => setShowPwd((v) => !v)}
                  >
                    <IonIcon icon={showPwd ? eyeOff : eye} />
                  </IonButton>
                </div>

                {loginError && (
                  <div className="auth-alert" role="alert">
                    <IonIcon icon={alertCircleOutline} aria-hidden="true" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div className="auth-options">
                  <label className="auth-remember">
                    <IonCheckbox
                      checked={remember}
                      aria-label={t("Recordarme")}
                      onIonChange={(e) => setRemember(e.detail.checked)}
                    />
                    <span>{t("Recordarme")}</span>
                  </label>
                  <IonButton
                    type="button"
                    fill="clear"
                    className="auth-link-btn"
                    onClick={() => setMode("email-recovery")}
                  >
                    {t("¿Olvidaste tu contraseña?")}
                  </IonButton>
                </div>

                <AuthSubmitButton
                  type="submit"
                  label={t("Ingresar")}
                  busyLabel={t("Ingresando…")}
                  busy={busy}
                  icon={arrowForward}
                />
              </form>

              <div className="auth-divider" role="separator" aria-hidden="true">
                <span>{t("o")}</span>
              </div>

              <div className="auth-activate-block">
                <span className="auth-activate-hint">
                  {t("¿Es tu primera vez aquí?")}
                </span>
                <IonButton
                  expand="block"
                  fill="outline"
                  className="auth-activate"
                  disabled={busy}
                  onClick={() => setMode("activation")}
                >
                  <IonIcon
                    slot="start"
                    icon={personAddOutline}
                    aria-hidden="true"
                  />
                  <span>{t("Activa tu cuenta")}</span>
                  <IonIcon
                    slot="end"
                    icon={chevronForwardOutline}
                    aria-hidden="true"
                  />
                </IonButton>
              </div>

              <p className="auth-tagline">
                <span>{t("Prevención")}</span>
                <i aria-hidden="true">·</i>
                <span>{t("Bienestar")}</span>
                <i aria-hidden="true">·</i>
                <span>{t("Salud")}</span>
              </p>
            </motion.div>
          ) : mode === "email-recovery" ? (
            <motion.div key="email-recovery" className="auth-body" {...panelMotion}>
              <EmailRecoveryForm
                initialEmail={email}
                onBack={() => setMode("login")}
                onUseLegacyRecovery={
                  LegacyIdRecoveryForm ? () => setMode("recovery") : undefined
                }
              />
            </motion.div>
          ) : mode === "activation" ? (
            <motion.div key="activation" className="auth-body" {...panelMotion}>
              <AccountActivationForm
                initialEmail={email}
                onBack={() => setMode("login")}
                onSignIn={(activationEmail) => {
                  setEmail(activationEmail);
                  setMode("login");
                }}
                onForgotPassword={(activationEmail) => {
                  setEmail(activationEmail);
                  setMode("email-recovery");
                }}
                onSignedIn={(activationEmail) =>
                  finishLogin({ email: activationEmail }, "app")
                }
              />
            </motion.div>
          ) : (
            <motion.div key="first" className="auth-body" {...panelMotion}>
              {LegacyIdRecoveryForm && (
                <Suspense fallback={<IonSpinner name="crescent" aria-label={t("Cargando…")} />}>
                  <LegacyIdRecoveryForm
                    onBack={() => setMode("email-recovery")}
                    onSignIn={() => setMode("login")}
                    onDone={() => {
                      setMode("login");
                      setPwd("");
                      showToast(
                        t("Contraseña actualizada. Inicia sesión con tu nueva contraseña."),
                        "ok",
                      );
                    }}
                  />
                </Suspense>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Ola decorativa de marca: cierra la pantalla sin competir con el
          formulario ni con el área táctil (puramente visual). */}
      <svg
        className="auth-wave"
        viewBox="0 0 390 84"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="auth-wave-back"
          d="M0 42c72-26 145-30 221-9 74 20 121 17 169-8v59H0Z"
        />
        <path
          className="auth-wave-front"
          d="M0 62c83-25 160-16 236 2 57 13 105 9 154-7v27H0Z"
        />
      </svg>
    </div>
  );
}
