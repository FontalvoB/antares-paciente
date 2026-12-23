import { LanguageQuerySync } from "./components/LanguageQuerySync";
import {
  setupIonicReact,
  IonApp,
  IonButton,
  IonSkeletonText,
} from "@ionic/react";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Provider as GraphqlProvider } from "urql";
import { createCommunityClient } from "./graphql/client";
import { QueryClientProvider, skipToken, useQuery } from "@tanstack/react-query";
import { queryClient } from "./utils/queryClient";
import { useVitaPush } from "./features/wellness/vita/useVitaPush";
import { registerForPush } from "./utils/pushNotifications";
import { AppProvider, useApp } from "./context/AppContext";
import { LegalConsentProvider } from "./context/LegalConsentContext";
import { AiDisclosureProvider } from "./context/AiDisclosureContext";
import { WearableProvider } from "./context/WearableContext";
import { HealthProvider } from "./context/HealthContext";
import { I18nProvider, useI18n } from "./i18n/I18nContext";
import { useKeyboardInset } from "./hooks/useKeyboardInset";
import { useStatusBarContrast } from "./hooks/useStatusBarContrast";
import { useTabletLayout } from "./hooks/useTabletLayout";
import { PanicOverlay } from "./components/PanicOverlay";
import { SosAccessEnabled } from "./components/patient-footer";
import { SosLayer } from "./components/SosLayer";
import { VitaWakeHost } from "./features/wellness/vita/VitaWake";
import { VitaWelcome } from "./components/VitaWelcome";
import { ToastHost } from "./components/ToastHost";
import { VitaReportHost } from "./features/wellness/vita/VitaReportHost";
import { NotificationBannerHost } from "./components/notifications/NotificationBannerHost";
import { NotificationAnchor } from "./components/notifications/notification-anchor";
import { OfflineBanner } from "./components/common/OfflineBanner";
import { LoginPage } from "./pages/LoginPage";
import { ConsentPreviewPage } from "./pages/ConsentPreviewPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { getAccessToken, persistAccessToken } from "./utils/authApi";
import { sessionUserId } from "./utils/sessionIdentity";
import { WellnessJourneyPage } from "./pages/WellnessJourneyPage";
import { startPilotAnalyticsDelivery } from "./features/wellness/analytics/pilot-analytics";
import { PaidWelcomePage } from "./pages/PaidWelcomePage";
import { PasswordResetPage } from "./pages/PasswordResetPage";
import { usePasswordResetLink } from "./features/auth/password-reset-link";
import {
  paidWelcomeConfigured,
  usePaidWelcomeLink,
} from "./features/wellness/activation/paid-welcome-link";
import { readPaidWelcomeStatus } from "./features/wellness/activation/paid-welcome-api";
import { journeyGenerationKey } from "./features/wellness/generation/journey-generation-key";
import type { JourneyGeneration, PaidGeneration } from "./features/wellness/generation/wellness-journey-api";
import type { Screen } from "./types";
import { VitaOpenGate, VitaOpenReady } from "./components/vita-open-gate";
import { TestsPage } from "./pages/TestsPage";
import { WellnessPlan } from "./features/wellness/home/WellnessPlan";
import { WellnessHome } from "./features/wellness/home/WellnessHome";
import { WellnessProtocol } from "./features/wellness/protocol/WellnessProtocol";
import { WellnessGoalPage } from "./features/wellness/goal/WellnessGoalPage";
import { WellnessCloseDay } from "./features/wellness/checkin/WellnessCloseDay";
import {
  SensitiveDataScreen,
  WellnessPrivacy,
} from "./features/wellness/privacy/WellnessPrivacy";
import {
  AccountLegalPrompt,
  AccountLegalStatusContext,
  isMembershipLegalGate,
  useAccountLegalAccess,
} from "./features/wellness/privacy/AccountLegalGate";
import {
  readWellnessConsent,
  wellnessPrivacyActor,
} from "./features/wellness/privacy/privacy-consent-store";
import { WellnessNotifications } from "./features/wellness/notifications/WellnessNotifications";
import { WellnessReminderHost } from "./features/wellness/notifications/WellnessReminderHost";
import { WellnessVitals } from "./features/wellness/vitals/WellnessVitals";
import { SupplementsPage } from "./features/wellness/supplements/SupplementsPage";
import { SupplementRegisterPage } from "./features/wellness/supplements/SupplementRegisterPage";
import { HomeSymptomsPage } from "./features/wellness/home/HomeSymptomsPage";
import { HomeEmergencyContactPage } from "./features/wellness/home/HomeEmergencyContactPage";
import { HomeWeightPage } from "./features/wellness/home/HomeWeightPage";
import { HomePacePage } from "./features/wellness/home/HomePacePage";
import { WellnessPointsPage } from "./features/wellness/points/WellnessPointsPage";
import {
  checkinOwner,
  syncMotorCheckins,
} from "./features/wellness/checkin/checkin-store";
// Pantallas secundarias pesadas (Comunidad con GraphQL/medios, Medicamentos
// con cámara/OCR, Año 365 con gráficas): se cargan bajo demanda para aligerar
// el bundle de arranque. Ningún otro módulo las importa de forma estática.
const CommunityPage = lazy(() =>
  import("./components/shell/CommunityRoute").then((m) => ({ default: m.CommunityPage })),
);
const MedicationsPage = lazy(() =>
  import("./components/shell/MedicationsRoute").then((m) => ({
    default: m.MedicationsPage,
  })),
);
const WellnessYearPage = lazy(() =>
  import("./features/wellness/year/WellnessYearPage").then((m) => ({
    default: m.WellnessYearPage,
  })),
);
// Arranque (PERF 7b4a79b0): Nutrición, Ejercicio, Perfil y la capa de voz
// (SDK de ElevenLabs) salen del bundle inicial. Se precargan en reposo al
// entrar a la app, así el primer toque no espera el chunk.
const loadWellnessDiet = () => import("./features/wellness/nutrition/WellnessDiet");
const loadWellnessExercise = () => import("./features/wellness/exercise/WellnessExercise");
const loadProfilePage = () => import("./pages/ProfilePage");
const loadVoiceOverlay = () => import("./components/VoiceOverlay");
const WellnessDiet = lazy(() => loadWellnessDiet().then((m) => ({ default: m.WellnessDiet })));
const WellnessExercise = lazy(() =>
  loadWellnessExercise().then((m) => ({ default: m.WellnessExercise })),
);
const ProfilePage = lazy(() => loadProfilePage().then((m) => ({ default: m.ProfilePage })));
const VoiceOverlay = lazy(() => loadVoiceOverlay().then((m) => ({ default: m.VoiceOverlay })));
const deferredModules = [loadVoiceOverlay, loadWellnessDiet, loadWellnessExercise, loadProfilePage];

// AWA-204: demo interna de los componentes base IA-native. Solo con
// herramientas de dev (`?motion-demo`); en producción Rollup elimina el chunk.
const MotionDemoPage = __DEV_TOOLS__
  ? lazy(() =>
      import("./pages/MotionDemoPage").then((m) => ({
        default: m.MotionDemoPage,
      })),
    )
  : null;

/** Esqueleto mientras llega el chunk de una pantalla diferida. */
function ScreenSkeleton() {
  const { t } = useI18n();
  return (
    <div className="screen" role="status" data-vita-loading="" aria-label={t("Cargando…")}>
      <div className="screen-scroll" style={{ padding: 16 }}>
        <IonSkeletonText animated style={{ width: "55%", height: 28 }} />
        <IonSkeletonText
          animated
          style={{
            width: "100%",
            height: 140,
            marginTop: 16,
            borderRadius: 16,
          }}
        />
        <IonSkeletonText
          animated
          style={{
            width: "100%",
            height: 140,
            marginTop: 12,
            borderRadius: 16,
          }}
        />
      </div>
    </div>
  );
}
import { AuthSplash } from "./components/AuthSplash";
import { PatientLayout } from "./components/PatientLayout";
import { InstantEnterContext } from "./components/shell/screen-peek";

setupIonicReact({ mode: "ios" });

const TRANSITION = { duration: 0.26, ease: [0.22, 1, 0.36, 1] } as const;

const paidWelcomeStatusKey = (accountId: string | null) => [
  "paid-welcome-status",
  accountId,
];

/** Misma consulta (y caché) para el gate legal del Shell y para el Router. */
function usePaidJourneyStatus(active = true) {
  const { flow, authLoading } = useApp();
  const browserDemo =
    import.meta.env.DEV &&
    import.meta.env.VITE_WELLNESS_JOURNEY_DEMO === "true" &&
    new URLSearchParams(window.location.search).get("wellnessJourney") === "1";
  const signedInAccountId =
    active && flow === "app" && !authLoading
      ? sessionUserId(getAccessToken())
      : null;
  const checkPaidJourney =
    paidWelcomeConfigured && !browserDemo && Boolean(signedInAccountId);
  const paidStatus = useQuery({
    queryKey: paidWelcomeStatusKey(signedInAccountId),
    queryFn: ({ signal }) => readPaidWelcomeStatus(signedInAccountId!, signal),
    enabled: checkPaidJourney,
    // Un fallo transitorio (token recién restaurado tras recargar) no debe dejar al
    // usuario en una pantalla de error: reintenta antes de bloquear.
    retry: 2,
    retryDelay: 400,
    staleTime: 60_000,
  });
  return {
    browserDemo,
    checkPaidJourney,
    paidStatus,
    // Solo una membresía confirmada por el servidor; la demo de navegador no tiene backend legal.
    linkedMembership: checkPaidJourney && paidStatus.data === true,
  };
}

function AssessmentScreen() {
  const signedIn = Boolean(sessionUserId(getAccessToken()));
  const access = useAccountLegalAccess(signedIn);
  return (
    <PatientLayout
      guidedModule="assessments"
      allowVita={signedIn && access.canEnter}
    >
      <TestsPage />
    </PatientLayout>
  );
}

function Router() {
  const { flow, screen, authLoading, user, logout, goBack, backTarget } =
    useApp();
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  // Pantalla a la que se llegó con el gesto de volver: ya estaba a la vista
  // detrás del panel, así que entra sin animación. Se olvida al navegar.
  const [instantFor, setInstantFor] = useState<Screen | null>(null);
  if (instantFor !== null && instantFor !== screen) setInstantFor(null);
  const instantEnter = instantFor === screen;
  const swipeBack = () => {
    setInstantFor(backTarget);
    goBack();
  };
  const { browserDemo, checkPaidJourney, paidStatus, linkedMembership } =
    usePaidJourneyStatus();
  const paidJourney = browserDemo || linkedMembership;

  if (authLoading || (checkPaidJourney && paidStatus.isPending))
    return <AuthSplash />;

  if (checkPaidJourney && paidStatus.isError && paidStatus.data === undefined) {
    return (
      <div className="screen journey-page">
        <main className="journey-status">
          <p role="alert">
            {t("No pudimos comprobar tu cuenta. Intenta de nuevo.")}
          </p>
          <IonButton
            onClick={() => void paidStatus.refetch()}
            disabled={paidStatus.isFetching}
          >
            {t("Reintentar")}
          </IonButton>
          <IonButton onClick={logout} fill="clear">
            {t("Cerrar sesión")}
          </IonButton>
        </main>
      </div>
    );
  }

  /** Contenido de una pantalla de la app (también el que asoma tras el gesto). */
  function screenContent(target: Screen): ReactNode {
    switch (target) {
      case "wellness-plan":
        return <WellnessPlan />;
      case "protocol":
        return <WellnessProtocol />;
      case "wellness-diet":
        return <WellnessDiet />;
      case "wellness-goal":
        return (
          <SensitiveDataScreen>
            <WellnessGoalPage />
          </SensitiveDataScreen>
        );
      case "wellness-exercise":
        return (
          <SensitiveDataScreen>
            <WellnessExercise />
          </SensitiveDataScreen>
        );
      case "wellness-checkin":
        return (
          <SensitiveDataScreen>
            <WellnessCloseDay />
          </SensitiveDataScreen>
        );
      case "wellness-privacy":
        return <WellnessPrivacy />;
      case "wellness-notifications":
        return <WellnessNotifications />;
      case "wellness-vitals":
        return (
          <SensitiveDataScreen>
            <WellnessVitals />
          </SensitiveDataScreen>
        );
      case "wellness-year":
        return (
          <SensitiveDataScreen>
            <WellnessYearPage />
          </SensitiveDataScreen>
        );
      case "prof":
        return <ProfilePage />;
      // KAN-135: Comunidad y Medicamentos, independientes del programa retirado.
      case "com":
        return <CommunityPage />;
      case "medications":
        return <MedicationsPage />;
      // Accesos «Para ahora» de Inicio: vistas completas con volver a Inicio.
      case "wellness-supplements":
        return <SupplementsPage />;
      case "wellness-supplements-new":
        return <SupplementRegisterPage />;
      case "wellness-symptoms":
        return <HomeSymptomsPage />;
      case "wellness-emergency":
        return <HomeEmergencyContactPage />;
      case "wellness-health":
        return <HomeWeightPage />;
      case "wellness-pace":
        return <HomePacePage />;
      case "wellness-points":
        return <WellnessPointsPage />;
      // TODO KAN-146: revisar el c?digo legado antes de volver a exponer m?dulos retirados.
      default:
        return <WellnessHome />;
    }
  }

  let content: ReactNode;

  if (flow === "login" || (paidJourney && flow === "onboarding")) {
    content = <LoginPage />;
  } else if (flow === "onboarding") {
    content = <OnboardingPage />;
  } else if (flow === "tests") {
    content = <AssessmentScreen />;
  } else {
    content = screenContent(screen);
  }

  const renderScreen = (generation?: PaidGeneration) => {
    const page = (
      <motion.div
        key={flow === "app" ? `app-${screen}` : flow}
        data-vita-screen={flow === "app" ? screen : undefined}
        data-vita-target={flow === "app" ? "screen.heading" : undefined}
        className="router-page"
        initial={
          reducedMotion || instantEnter
            ? false
            : { opacity: 0, y: 24, scale: 0.985 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={
          reducedMotion ? { opacity: 1 } : { opacity: 0, y: -14, scale: 0.985 }
        }
        transition={reducedMotion ? { duration: 0 } : TRANSITION}
      >
        {generation && screen === "home" ? (
          <WellnessHome paidGeneration={generation} />
        ) : (
          <Suspense fallback={<ScreenSkeleton />}>{content}</Suspense>
        )}
      </motion.div>
    );
    // El marco y su barra permanecen montados al navegar entre módulos.
    // Un overlay de la pantalla saliente no debe retrasar la entrada de la siguiente.
    const peek = (target: Screen) => (
      <div className="router-page">
        <Suspense fallback={<ScreenSkeleton />}>
          {generation && target === "home" ? (
            <WellnessHome paidGeneration={generation} />
          ) : (
            screenContent(target)
          )}
        </Suspense>
      </div>
    );
    return flow === "app" ? (
      <PatientLayout screen={screen} renderPeek={peek} onSwipeBack={swipeBack}>
        <InstantEnterContext.Provider value={instantEnter}>
          {page}
        </InstantEnterContext.Provider>
      </PatientLayout>
    ) : (
      <AnimatePresence mode="wait" initial={false}>
        {page}
      </AnimatePresence>
    );
  };
  if (paidJourney && flow === "app") {
    const accountId = sessionUserId(getAccessToken()) ?? user.id;
    return accountId ? (
      <WellnessJourneyPage key={accountId} userId={accountId}>
        {renderScreen}
      </WellnessJourneyPage>
    ) : (
      <LoginPage />
    );
  }

  return renderScreen();
}

function Shell() {
  const { user, flow, screen, navigate, authLoading, finishLogin, logout, voiceOpen } = useApp();
  const [notificationAnchor, setNotificationAnchor] = useState<HTMLElement | null>(null);
  const { lang } = useI18n();
  const welcome = usePaidWelcomeLink();
  // AWA-110: el enlace de contraseña nueva se muestra por encima de las rutas
  // normales (con o sin sesión), pero no interrumpe una bienvenida en curso.
  const passwordReset = usePasswordResetLink();
  // Una membresía pagada no entra al cuestionario ni al plan sin aceptar los
  // documentos publicados, aunque el flag global de este build esté apagado.
  // Con un enlace de bienvenida abierto la sesión actual puede no ser la de la membresía.
  const { browserDemo, linkedMembership, checkPaidJourney, paidStatus } =
    usePaidJourneyStatus(!welcome.link);
  const legalAccess = useAccountLegalAccess(
    flow === "app" && !authLoading,
    linkedMembership,
  );
  // Mientras se confirma la membresía no se sincroniza ni se registra push.
  const appReady =
    legalAccess.canEnter &&
    !(checkPaidJourney && paidStatus.data === undefined);
  const wellnessOwner = checkinOwner(user);
  const motorAccount = sessionUserId(getAccessToken());
  const privacyActor = wellnessPrivacyActor(user);
  useVitaPush(appReady && flow === "app" ? privacyActor : "", screen, navigate);
  const paidQuestionnaire = flow === "app" && !authLoading && (browserDemo || linkedMembership);
  // Observe the wizard's cache without fetching. A generation record exists as
  // soon as the server has accepted the questionnaire, even if the plan is not ready.
  const { data: submittedQuestionnaire } = useQuery<JourneyGeneration | null>({
    queryKey: journeyGenerationKey(paidQuestionnaire ? motorAccount ?? user.id ?? null : null, lang),
    queryFn: skipToken,
    enabled: false,
  });

  useEffect(() => {
    if (flow !== "app" || authLoading || !appReady || welcome.link || !motorAccount) return;
    return startPilotAnalyticsDelivery(motorAccount);
  }, [flow, authLoading, appReady, welcome.link, motorAccount]);

  useEffect(() => {
    if (flow !== "app" || !appReady) return;
    const sync = () => {
      if (motorAccount) void syncMotorCheckins(motorAccount);
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [flow, appReady, motorAccount]);

  // La capa de voz (SDK de ElevenLabs) no se pide en el arranque: se monta en
  // reposo, con el primer gesto sobre el orbe (VitaOpenGate) o si algo abre la
  // voz. Las pantallas diferidas se precargan en el mismo momento.
  const [voiceArmed, setVoiceArmed] = useState(false);
  const armVoice = useCallback(() => setVoiceArmed(true), []);
  useEffect(() => {
    if (flow !== "app" || !appReady) return;
    let cancelled = false;
    let idleId: number | undefined;
    const settle = () => {
      if (cancelled) return;
      deferredModules.forEach((load) => void load().catch(() => undefined));
      setVoiceArmed(true);
    };
    // WKWebView (iOS) no tiene requestIdleCallback: se espera a que el
    // arranque se asiente y, donde exista, además al reposo real.
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(settle, { timeout: 2000 });
      } else settle();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
    };
  }, [flow, appReady]);

  // Inset global del teclado virtual (una sola instancia para toda la app).
  useKeyboardInset();
  // Hora/batería legibles: iconos de la barra de estado según el fondo real.
  useStatusBarContrast();
  useTabletLayout();

  useEffect(() => {
    if (
      flow !== "app" ||
      !appReady ||
      !readWellnessConsent("notifications", privacyActor)
    )
      return;
    void registerForPush({
      language: lang,
      onOpenHome: () => navigate("home"),
    });
  }, [flow, appReady, lang, navigate, privacyActor]);

  const finishPaidWelcome = (
    email: string,
    accessToken: string,
    name?: string,
  ) => {
    const accountId = sessionUserId(accessToken);
    if (!accountId) throw new Error("Sesión de activación inválida.");
    persistAccessToken(accessToken);
    finishLogin(name ? { email, nombre: name } : { email }, "app");
    navigate("home");
    // El Auth acaba de confirmar el vínculo. Antes del cuestionario se piden los
    // documentos de la cuenta; el servidor vuelve a verificarlos en cada operación.
    queryClient.setQueryData(paidWelcomeStatusKey(accountId), true);
    welcome.dismiss();
  };

  const showingWelcome = Boolean(welcome.link);
  const resetArrival = showingWelcome ? null : passwordReset.arrival;
  // Bienvenida o contraseña nueva: sin Vita, voz ni recordatorios encima.
  const showingLinkFlow = showingWelcome || Boolean(resetArrival);
  // Confirmación de membresía (incluye carga y error): sin SOS flotante encima
  // de la decisión legal. El resto de pantallas conserva el SOS global.
  const showingMembershipGate =
    welcome.launchReady && !showingLinkFlow && isMembershipLegalGate(legalAccess);
  const awaitingPaidQuestionnaire = !showingLinkFlow &&
    ((checkPaidJourney && paidStatus.data === undefined) ||
      (paidQuestionnaire && submittedQuestionnaire == null));
  const signOutAfterReset = (id: number) => {
    // Solo por decisión explícita tras el éxito; recibir el enlace no cierra sesión.
    void logout();
    passwordReset.dismiss(id);
  };
  return (
    <div className="app-stage">
      <div className="app-shell">
        <div className="app-safe-viewport">
          {!welcome.launchReady || (showingWelcome && authLoading) ? (
            <AuthSplash />
          ) : welcome.link ? (
            <PaidWelcomePage
              key={welcome.link.id}
              link={welcome.link}
              setSubmitting={welcome.setSubmitting}
              onClose={welcome.dismiss}
              onLinked={finishPaidWelcome}
            />
          ) : resetArrival ? (
            <PasswordResetPage
              key={resetArrival.id}
              arrival={resetArrival}
              signedIn={Boolean(getAccessToken())}
              onClose={() => passwordReset.dismiss(resetArrival.id)}
              onSignOut={() => signOutAfterReset(resetArrival.id)}
              onCredentialsSpent={() =>
                passwordReset.discardCredentials(resetArrival.id)
              }
            />
          ) : legalAccess.canEnter ? (
            <AccountLegalStatusContext.Provider value={legalAccess.status}>
              <NotificationAnchor.Provider value={setNotificationAnchor}>
                <SosAccessEnabled.Provider value={!showingMembershipGate && !awaitingPaidQuestionnaire}>
                  {/* AWA-153: Apple Salud → Vitales (Perfil › Conexiones). */}
                  <HealthProvider>
                    <Router />
                  </HealthProvider>
                </SosAccessEnabled.Provider>
              </NotificationAnchor.Provider>
            </AccountLegalStatusContext.Provider>
          ) : (
            <AccountLegalPrompt access={legalAccess} />
          )}
        </div>
        {!showingLinkFlow && appReady && (
          <>
            <VitaOpenGate onHold={armVoice} />
            {(voiceArmed || voiceOpen) && (
              <Suspense fallback={null}>
                <VoiceOverlay />
                <VitaOpenReady />
              </Suspense>
            )}
          </>
        )}
        {!showingLinkFlow &&
          appReady &&
          !authLoading &&
          flow === "app" &&
          motorAccount && <VitaWakeHost key={`vita-wake:${motorAccount}`} />}
        <ToastHost />
        <VitaReportHost key={`vita-report:${motorAccount}`} />
        {!showingLinkFlow && welcome.launchReady && !authLoading && flow === "app" &&
          appReady && !awaitingPaidQuestionnaire && motorAccount && (
            <NotificationBannerHost key={`notification-banners:${motorAccount}`} account={motorAccount} anchor={notificationAnchor} />
        )}
        {!showingLinkFlow && appReady && <VitaWelcome />}
        <OfflineBanner />
        {!showingLinkFlow && !authLoading && flow === "app" && appReady && (
          // Prefijo por host: ambos se remontan por cuenta y son hermanos, así
          // que la key cruda del usuario se repetía (aviso de React).
          <WellnessReminderHost key={`wellness-reminders:${wellnessOwner}`} />
        )}
        {/* KAN-137: Solo la emergencia activa se eleva sobre las demás capas. */}
        <SosLayer>
          <PanicOverlay />
        </SosLayer>
      </div>
    </div>
  );
}

export default function App() {
  // KAN-135: Comunidad vuelve al mapa y necesita su cliente urql. Se recrea en
  // cada transición de sesión para no servir cache ni WS de la cuenta anterior.
  const [communityClient, setCommunityClient] = useState(createCommunityClient);
  const resetSessionCache = useCallback(() => {
    queryClient.clear();
    setCommunityClient(createCommunityClient());
  }, []);

  if (
    MotionDemoPage &&
    new URLSearchParams(window.location.search).has("motion-demo")
  ) {
    return (
      <I18nProvider>
        <IonApp>
          <MotionConfig reducedMotion="user">
            <Suspense fallback={null}>
              <MotionDemoPage />
            </Suspense>
          </MotionConfig>
        </IonApp>
      </I18nProvider>
    );
  }

  if (
    __DEV_TOOLS__ &&
    new URLSearchParams(window.location.search).has("consent-test")
  ) {
    return (
      <I18nProvider>
        <IonApp>
          <ConsentPreviewPage
            longText={
              new URLSearchParams(window.location.search).get(
                "consent-test",
              ) === "long"
            }
          />
        </IonApp>
      </I18nProvider>
    );
  }

  return (
    <GraphqlProvider value={communityClient}>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <LanguageQuerySync />
          <IonApp>
            <LegalConsentProvider>
              <AiDisclosureProvider>
                <AppProvider onResetSessionCache={resetSessionCache}>
                  <WearableProvider>
                    <MotionConfig reducedMotion="user">
                      <Shell />
                    </MotionConfig>
                  </WearableProvider>
                </AppProvider>
              </AiDisclosureProvider>
            </LegalConsentProvider>
          </IonApp>
        </I18nProvider>
      </QueryClientProvider>
    </GraphqlProvider>
  );
}
