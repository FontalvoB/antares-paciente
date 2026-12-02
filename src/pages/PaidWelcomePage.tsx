import { IonAccordion, IonAccordionGroup, IonButton, IonCheckbox, IonIcon, IonInput, IonItem, IonLabel, IonSpinner } from "@ionic/react";
import { linkOutline } from "ionicons/icons";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Screen, Scroll } from "../components/Screen";
import { useApp } from "../context/AppContext";
import { PaidJourneyMasthead } from "../features/wellness/components/PaidJourneyMasthead";
import { PasswordStep, WellnessStepper } from "../features/wellness/components/onboarding";
import {
  completePaidWelcome, preparePaidWelcome, redeemPaidWelcome,
} from "../features/wellness/activation/paid-welcome-api";
import type { WelcomeSetup } from "../features/wellness/activation/paid-welcome-api";
import type { PaidWelcomeLink } from "../features/wellness/activation/paid-welcome-link";
import { useI18n } from "../i18n/I18nContext";
import { ApiError } from "../utils/apiClient";
import { authenticateEmail, ensureFreshAccessToken, getAccessToken, HttpStatusError } from "../utils/authApi";
import "../features/wellness/paid-welcome.css";

type Failure = "invalid" | "network" | "documents" | "rate" | "password" | "details" | "login";
const initialDetails = { firstName: "", lastName: "", emergencyName: "", emergencyPhone: "" };
const isPhone = (text: string) => /^\+[1-9]\d{7,14}$/.test(text);
const normalizePhone = (text: string) => text.trim().replace(/[\s()-]/g, "");
const matchesEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const stepTitles = ["Tu nombre", "Contacto de emergencia", "Revisa y acepta", "Crea tu contraseña"] as const;

function failureReason(error: unknown): Failure {
  if (error instanceof ApiError) {
    if (error.code === "invalid_activation_link" || error.status === 404) return "invalid";
    if (error.code === "consent_unavailable") return "documents";
    if (error.code === "invalid_contact_details") return "details";
    if (error.code === "password_policy") return "password";
    if (error.status === 429) return "rate";
  }
  if (error instanceof HttpStatusError) {
    if (error.status === 429) return "rate";
    if (error.status < 500) return "login";
  }
  return "network";
}

export function PaidWelcomePage({
  link, setSubmitting, onClose, onLinked,
}: {
  link: PaidWelcomeLink;
  setSubmitting: (active: boolean) => void;
  onClose: () => void;
  onLinked: (email: string, accessToken: string, name?: string) => void;
}) {
  const { t, setLang } = useI18n();
  const { user, logout } = useApp();
  const [setup, setSetup] = useState<WelcomeSetup | null>(null);
  const [loadError, setLoadError] = useState<Failure | null>(link.invitation ? null : "invalid");
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(initialDetails);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [linked, setLinked] = useState(false);
  const prepared = useRef<{ attempt: number; value: Promise<WelcomeSetup> } | null>(null);
  const action = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => { setLang(link.language); }, [link.language, setLang]);
  useEffect(() => {
    if (!link.invitation) return;
    if (prepared.current?.attempt !== attempt) {
      // El prepare no consume el enlace. Reutilizar la misma lectura en StrictMode.
      prepared.current = { attempt, value: preparePaidWelcome(link.invitation, AbortSignal.timeout(12000)) };
    }
    let active = true;
    void prepared.current.value.then(
      (result) => { if (active) setSetup(result); },
      (failure: unknown) => { if (active) setLoadError(failureReason(failure)); },
    );
    return () => { active = false; };
  }, [link, attempt]);
  useEffect(() => () => {
    if (action.current) {
      action.current.abort();
      setSubmitting(false);
    }
  }, [setSubmitting]);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    title.current?.focus();
  }, [setup?.status, step, loadError, linked]);

  const currentSession = Boolean(getAccessToken());
  const existing = setup?.status === "sign_in_required";
  const sameAccount = existing && currentSession && matchesEmail(user.email ?? "", setup.email);
  const mustSignOut = currentSession && !sameAccount;
  const messages: Record<Failure, string> = {
    invalid: "No es posible continuar la activación con este enlace.",
    network: "No pudimos continuar. Revisa tu conexión e intenta de nuevo.",
    documents: "Los documentos de esta activación no están disponibles. Intenta de nuevo.",
    rate: "Espera un momento e intenta de nuevo.",
    password: "La contraseña no cumple los requisitos.",
    details: "Completa los nombres y verifica el teléfono de emergencia.",
    login: "No pudimos iniciar sesión. Revisa tu contraseña e intenta de nuevo.",
  };
  const blockingError = loadError ?? (error === "invalid" ? error : null);
  const change = (field: keyof typeof details) => (value: string) => {
    setDetails((prev) => ({ ...prev, [field]: value }));
    setError(null);
  };

  const refresh = () => {
    setSetup(null);
    setLoadError(null);
    setError(null);
    setAccepted([]);
    setAttempt((value) => value + 1);
  };

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (action.current) return;
    setSubmitting(true);
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setError(null);
    try {
      await operation(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure instanceof ApiError && ["document_version_changed", "sign_in_required"].includes(failure.code ?? "")) {
          if (failure.code === "document_version_changed") setStep(2);
          setPassword("");
          setConfirmation("");
          refresh();
        } else {
          setError(failureReason(failure));
        }
      }
    } finally {
      action.current = null;
      setSubmitting(false);
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function submit(signal: AbortSignal) {
    if (!setup || mustSignOut) return;
    if (!existing && !linked && setup.status === "setup_required") {
      if (setup.documents.some((doc) => !accepted.includes(doc.versionId))) return;
      await completePaidWelcome(setup.setupTicket, {
        firstName: details.firstName.trim(),
        lastName: details.lastName.trim(),
        emergencyName: details.emergencyName.trim(),
        emergencyPhone: normalizePhone(details.emergencyPhone),
        password,
        versionIds: setup.documents.map((doc) => doc.versionId),
      }, signal);
      if (signal.aborted) return;
      setLinked(true);
    }

    const accessToken = sameAccount ? await ensureFreshAccessToken()
      : (await authenticateEmail(setup.email, password, false, signal)).accessToken;
    if (signal.aborted) return;
    if (!accessToken) throw new Error("Sesión de activación inválida.");
    if (existing) await redeemPaidWelcome(setup.setupTicket, accessToken, signal);
    if (!signal.aborted) {
      const name = existing ? (sameAccount ? user.nombre : undefined)
        : `${details.firstName.trim()} ${details.lastName.trim()}`;
      onLinked(setup.email, accessToken, name);
    }
  }

  const next = (event: FormEvent) => {
    event.preventDefault();
    const valid = step === 0 ? details.firstName.trim() && details.lastName.trim()
      : step === 1 ? details.emergencyName.trim() && isPhone(normalizePhone(details.emergencyPhone))
      : setup?.status === "setup_required" && setup.documents.every((doc) => accepted.includes(doc.versionId));
    if (!valid) { setError("details"); return; }
    setError(null);
    setStep((value) => value + 1);
  };
  const back = () => { setError(null); setStep((value) => value - 1); };
  const invalidLink = blockingError === "invalid";
  const heading = invalidLink ? t("No pudimos abrir este enlace")
    : blockingError || !setup ? t("Activa tu membresía")
    : mustSignOut ? t("Confirma la cuenta de tu membresía")
    : existing ? t("Ya tienes una cuenta")
    : linked ? t("Tu cuenta está lista")
    : t(stepTitles[step]);

  return (
    <Screen className="journey-page journey-setup paid-welcome-screen" hideNav>
      <Scroll ref={scroll} className="journey-scroll" noNav>
        <PaidJourneyMasthead subtitle={t("Bienvenida")} />
        <main className={`journey-status paid-welcome${invalidLink ? " paid-welcome--invalid" : ""}`}>
          {setup && !existing && !linked && !mustSignOut && !blockingError && <WellnessStepper current={step + 1} total={4} />}
          {invalidLink && <>
            <IonIcon className="paid-welcome-invalid-icon" icon={linkOutline} aria-hidden="true" />
            <p className="paid-welcome-eyebrow">{t("Activa tu membresía")}</p>
          </>}
          <h1 ref={title} tabIndex={-1} className="wl-title">{heading}</h1>

          {invalidLink ? (
            <InvalidWelcomeLink message={t(messages.invalid)} signedIn={currentSession} busy={busy} onClose={onClose} />
          ) : blockingError ? (
            <>
              <p role="alert">{t(messages[blockingError])}</p>
              <IonButton expand="block" fill="outline" onClick={refresh}>{t("Reintentar")}</IonButton>
            </>
          ) : !setup ? (
            <p role="status"><IonSpinner name="crescent" aria-hidden="true" /> {t("Abriendo tu acceso…")}</p>
          ) : mustSignOut ? (
            <>
              <p>{t("Esta invitación es para {email}. Cierra sesión para continuar.", { email: setup.email })}</p>
              <IonButton expand="block" disabled={busy} onClick={() => void run(async () => { await logout(); })}>
                {t("Cerrar sesión y continuar")}
              </IonButton>
            </>
          ) : existing || linked ? (
            <form className="wl-summary" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void run(submit); }}>
              <p>{sameAccount ? t("Vincula tu membresía a esta cuenta para continuar.")
                : existing ? t("Inicia sesión para activar tu membresía.") : t("Inicia sesión para elegir tu objetivo.")}</p>
              <IonInput className="auth-input" type="email" label={t("Correo de tu membresía")} labelPlacement="stacked"
                autocomplete="username" readonly value={setup.email} />
              {!sameAccount && <IonInput className="auth-input" label={t("Contraseña")} labelPlacement="stacked"
                type="password" autocomplete="current-password" enterkeyhint="go" required maxlength={128}
                value={password} disabled={busy} onIonInput={(event) => setPassword(event.detail.value ?? "")} />}
              {error && <p role="alert" className="wl-note wl-note-danger">{t(messages[error])}</p>}
              <IonButton type="submit" expand="block" disabled={busy || !sameAccount && !password}>
                {busy ? t("Ingresando…") : sameAccount ? t("Vincular y continuar") : t("Iniciar sesión y continuar")}
              </IonButton>
            </form>
          ) : setup.status === "setup_required" && step === 3 ? (
            <PasswordStep password={password} confirm={confirmation} onPasswordChange={setPassword}
              onConfirmChange={setConfirmation} onSubmit={() => void run(submit)} onBack={back}
              busy={busy} error={error ? messages[error] : null} requireLowercase />
          ) : setup.status === "setup_required" ? (
            <form className="wl-summary" onSubmit={next}>
              {step === 0 && <>
                <IonInput className="auth-input" label={t("Correo de tu membresía")} labelPlacement="stacked"
                  type="email" readonly value={setup.email} />
                <WelcomeInput label={t("Nombre")} value={details.firstName} autocomplete="given-name" onChange={change("firstName")} />
                <WelcomeInput label={t("Apellido")} value={details.lastName} autocomplete="family-name" onChange={change("lastName")} />
              </>}
              {step === 1 && <>
                <WelcomeInput label={t("Nombre del contacto de emergencia")} value={details.emergencyName} onChange={change("emergencyName")} />
                <WelcomeInput label={t("Teléfono del contacto de emergencia")} value={details.emergencyPhone} type="tel"
                  maxlength={24} onChange={change("emergencyPhone")} />
                <p className="wl-sub">{t("Incluye el código de país, por ejemplo +57.")}</p>
              </>}
              {step === 2 && (
                <div className="wl-summary">
                  {setup.documents.map((doc) => (
                    <div className="paid-welcome-document" key={doc.versionId}>
                      <IonAccordionGroup>
                        <IonAccordion>
                          <IonItem slot="header"><IonLabel className="ion-text-wrap">{doc.title}</IonLabel></IonItem>
                          <div slot="content" className="paid-welcome-document-copy" lang={link.language}>{doc.content}</div>
                        </IonAccordion>
                      </IonAccordionGroup>
                      <IonCheckbox className="paid-welcome-accept" checked={accepted.includes(doc.versionId)}
                        onIonChange={(event) => setAccepted((values) => event.detail.checked
                          ? [...new Set([...values, doc.versionId])] : values.filter((id) => id !== doc.versionId))}>
                        {t("Acepto {document}", { document: doc.title })}
                      </IonCheckbox>
                    </div>
                  ))}
                </div>
              )}
              {error && <p role="alert" className="wl-note wl-note-danger">{t(messages[error])}</p>}
              <IonButton type="submit" expand="block" disabled={step === 2 && accepted.length !== 2}>{t("Continuar")}</IonButton>
              {step > 0 && <IonButton fill="clear" onClick={back}>{t("Volver")}</IonButton>}
            </form>
          ) : null}

          {!invalidLink && <IonButton expand="block" fill="clear" disabled={busy} onClick={onClose}>{t("Cerrar")}</IonButton>}
        </main>
      </Scroll>
    </Screen>
  );
}

const invalidLinkSteps = [
  "Busca el correo de bienvenida más reciente de tu membresía.",
  "Ábrelo en la app de correo de tu teléfono y toca el botón para abrir la app.",
  "Si sigue sin abrirse, pide ayuda a soporte e indica el correo con el que compraste tu membresía.",
] as const;

// No se infiere la causa: el servidor no la expone y cualquier motivo sería una suposición.
function InvalidWelcomeLink({ message, signedIn, busy, onClose }: {
  message: string; signedIn: boolean; busy: boolean; onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <p role="alert" className="paid-welcome-lead">{message}</p>
      <section className="paid-welcome-help" aria-labelledby="paid-welcome-help-title">
        <h2 id="paid-welcome-help-title">{t("¿Aún no tienes cuenta?")}</h2>
        <ol className="paid-welcome-steps" role="list">
          {invalidLinkSteps.map((text) => <li key={text}>{t(text)}</li>)}
        </ol>
      </section>
      <section className="paid-welcome-signin" aria-labelledby={signedIn ? undefined : "paid-welcome-signin-title"}>
        {!signedIn && <>
          <h2 id="paid-welcome-signin-title">{t("¿Ya activaste tu membresía?")}</h2>
          <p>{t("Inicia sesión con el correo de tu membresía.")}</p>
        </>}
        <IonButton expand="block" fill="outline" disabled={busy} onClick={onClose}>
          {signedIn ? t("Cerrar") : t("Iniciar sesión")}
        </IonButton>
      </section>
    </>
  );
}

function WelcomeInput({ label, value, type = "text", maxlength = 100, autocomplete = "off", onChange }: {
  label: string; value: string; type?: "text" | "tel"; maxlength?: number;
  autocomplete?: "off" | "given-name" | "family-name";
  onChange: (value: string) => void;
}) {
  return <IonInput className="auth-input" label={label} labelPlacement="stacked" type={type}
    autocomplete={autocomplete} maxlength={maxlength} value={value} required
    onIonInput={(event) => onChange(event.detail.value ?? "")} />;
}
