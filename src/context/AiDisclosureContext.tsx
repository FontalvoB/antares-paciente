import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Browser } from "@capacitor/browser";
import {
  IonButton,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from "@ionic/react";
import { chatbubbleEllipsesOutline, close as closeIcon, documentTextOutline, imageOutline, micOutline, openOutline, shieldCheckmarkOutline, sparklesOutline } from "ionicons/icons";
import { AiDisclosureDetails } from "../components/AiDisclosureDetails";
import { useI18n } from "../i18n/I18nContext";
import { onSessionInvalid } from "../utils/authApi";
import { PRIVACY_POLICY_URL } from "../utils/legalLinks";
import {
  acceptAiDisclosure,
  aiDisclosureAccepted,
  aiDisclosureAcceptedAt,
  aiDisclosureUserId,
  registerAiDisclosurePrompt,
  withdrawAiDisclosure,
  type AiDisclosureScope,
} from "../utils/aiDisclosure";
import "./ai-disclosure.css";

interface AiDisclosureContextValue {
  /** Abre el aviso para revisar el estado o retirar el permiso desde Perfil. */
  openAiDisclosure: () => void;
  accepted: boolean;
}

const AiDisclosureContext = createContext<AiDisclosureContextValue>({
  openAiDisclosure: () => {},
  accepted: false,
});
export const useAiDisclosure = () => useContext(AiDisclosureContext);

type PendingDecision = { resolve: (accepted: boolean) => void };

const scopeLabels: Record<AiDisclosureScope, string> = {
  chat: "Chat con IA",
  voice: "Asistente de voz",
  food: "Análisis de fotos de alimentos",
  lab: "Análisis de exámenes de laboratorio",
  "patient-ai": "Análisis y planes personalizados con IA",
};
const scopeIcons: Record<AiDisclosureScope, string> = {
  chat: chatbubbleEllipsesOutline,
  voice: micOutline,
  food: imageOutline,
  lab: documentTextOutline,
  "patient-ai": sparklesOutline,
};

export function AiDisclosureProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [presentation, setPresentation] = useState(0);
  const [scope, setScope] = useState<AiDisclosureScope | null>(null);
  const [checked, setChecked] = useState(false);
  const [accepted, setAccepted] = useState(() => aiDisclosureAccepted());
  const [acceptedAt, setAcceptedAt] = useState<string | null>(() =>
    aiDisclosureAcceptedAt(),
  );
  const pending = useRef<PendingDecision | null>(null);
  const openRef = useRef(false);
  const subject = useRef<string | null>(null);
  const presentationRef = useRef(0);

  const close = useCallback((acceptedDecision?: boolean) => {
    pending.current?.resolve(acceptedDecision === true);
    pending.current = null;
    openRef.current = false;
    setOpen(false);
    setChecked(false);
    setScope(null);
  }, []);

  const refresh = useCallback(() => {
    setAccepted(aiDisclosureAccepted());
    setAcceptedAt(aiDisclosureAcceptedAt());
  }, []);

  useEffect(
    () =>
      registerAiDisclosurePrompt(async (requestedScope, _locale, signal) => {
        if (openRef.current || signal?.aborted) return false;
        const identity = aiDisclosureUserId();
        if (!identity) return false;
        if (aiDisclosureAccepted(identity)) return true;
        subject.current = identity;
        openRef.current = true;
        setPresentation(++presentationRef.current);
        setScope(requestedScope);
        setChecked(false);
        setOpen(true);
        return new Promise<boolean>((resolve) => {
          const onAbort = () => close();
          pending.current = {
            resolve: (decision) => {
              signal?.removeEventListener("abort", onAbort);
              resolve(decision);
            },
          };
          signal?.addEventListener("abort", onAbort, { once: true });
        });
      }),
    [close],
  );

  useEffect(() => {
    const reset = () => {
      close();
      refresh();
    };
    const stopSession = onSessionInvalid(reset);
    return () => {
      stopSession();
      reset();
    };
  }, [close, refresh]);

  const openAiDisclosure = useCallback(() => {
    if (openRef.current) return;
    subject.current = aiDisclosureUserId();
    openRef.current = true;
    setPresentation(++presentationRef.current);
    setScope(null);
    setChecked(false);
    setOpen(true);
    refresh();
  }, [refresh]);

  const identityMatches = () => subject.current === aiDisclosureUserId();

  const accept = () => {
    if (!checked || !identityMatches()) return;
    acceptAiDisclosure();
    refresh();
    if (pending.current) close(true);
    else setOpen(false);
  };

  const decline = () => close(false);
  const withdraw = () => {
    if (!identityMatches()) return;
    withdrawAiDisclosure();
    refresh();
    setChecked(false);
  };

  const openPrivacyPolicy = async () => {
    try {
      await Browser.open({
        url: PRIVACY_POLICY_URL,
        presentationStyle: "popover",
      });
    } catch {
      // El enlace también está disponible en Perfil; no se bloquea la decisión.
    }
  };

  return (
    <AiDisclosureContext.Provider value={{ openAiDisclosure, accepted }}>
      {children}
      <IonModal
        key={presentation}
        isOpen={open}
        className="ai-disclosure-modal"
        backdropDismiss={!pending.current}
        onDidDismiss={() => {
          if (presentationRef.current === presentation) close(false);
        }}
        aria-labelledby="ai-disclosure-title"
      >
        <IonHeader className="ion-no-border">
          <IonToolbar>
            <IonTitle>{t("Privacidad de IA")}</IonTitle>
            <IonButton slot="end" fill="clear" className="ai-disclosure-close" aria-label={t("Cerrar")} onClick={() => close(false)}>
              <IonIcon slot="icon-only" icon={closeIcon} aria-hidden="true" />
            </IonButton>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ai-disclosure-scroll">
          <div className="ai-disclosure-inner">
            <header className="ai-disclosure-hero">
              <span className="ai-disclosure-shield"><IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" /></span>
              <h1 id="ai-disclosure-title">{t("Uso de inteligencia artificial")}</h1>
              <p>{t("Conoce qué datos se comparten y quién los recibe antes de usar la IA.")}</p>
              {scope && (
                <div className="ai-disclosure-scope" role="status">
                  <IonIcon icon={scopeIcons[scope]} aria-hidden="true" />
                  {t("Vas a usar: {scope}", { scope: t(scopeLabels[scope]) })}
                </div>
              )}
            </header>

            <AiDisclosureDetails />

            <div className="ai-disclosure-decision">
              <IonButton className="ai-privacy-link" fill="clear" onClick={() => void openPrivacyPolicy()}>
                <IonIcon slot="end" icon={openOutline} aria-hidden="true" />
                {t("Leer la política de privacidad")}
              </IonButton>
              {accepted ? (
                <>
                  <p role="status">
                    <IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />{" "}
                    {acceptedAt
                      ? t("Permiso concedido el {date}", { date: new Date(acceptedAt).toLocaleDateString() })
                      : t("Permiso concedido")}
                  </p>
                  <IonButton expand="block" fill="outline" color="danger" onClick={withdraw}>
                    {t("Retirar permiso de IA")}
                  </IonButton>
                </>
              ) : (
                <>
                  <IonCheckbox checked={checked} onIonChange={(event) => setChecked(event.detail.checked)} labelPlacement="end">
                    {t("Entiendo qué datos se comparten, quién los recibe y doy mi permiso para usar la IA.")}
                  </IonCheckbox>
                  <div className="ai-disclosure-actions">
                    <IonButton expand="block" className="ai-disclosure-submit" disabled={!checked} onClick={accept}>
                      {t("Aceptar y continuar")}
                    </IonButton>
                    <IonButton expand="block" fill="clear" onClick={decline}>{t("No permitir")}</IonButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </IonContent>
      </IonModal>
    </AiDisclosureContext.Provider>
  );
}
