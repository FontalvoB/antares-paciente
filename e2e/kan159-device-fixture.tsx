import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { IonApp, IonButton, setupIonicReact } from "@ionic/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppProvider, useApp } from "../src/context/AppContext";
import { HealthProvider, useHealth } from "../src/context/HealthContext";
import { WearableProvider, useWearable } from "../src/context/WearableContext";
import { I18nProvider } from "../src/i18n/I18nContext";
import { LoginPage } from "../src/pages/LoginPage";
import { HealthAccessoryPage } from "../src/pages/HealthAccessoryPage";
import { WearablePage } from "../src/pages/WearablePage";
import { WellnessPrivacy, SensitiveDataScreen } from "../src/features/wellness/privacy/WellnessPrivacy";
import { WellnessVitals } from "../src/features/wellness/vitals/WellnessVitals";
import "@ionic/react/css/core.css";
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";
import "../src/theme/variables.css";
import "../src/theme/global.css";

setupIonicReact({ mode: "ios" });
const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const watch = new URLSearchParams(location.search).get("device") === "watch";

// La navegación de producción retiró estas pantallas. Este montaje las conecta
// únicamente para QA sin alterar el mapa de navegación ni el bundle de la app.
function HealthScreen() {
  const health = useHealth();
  const opened = useRef(false);
  const sync = health?.sync;
  useEffect(() => {
    if (sync && !opened.current) {
      opened.current = true;
      void sync("open");
    }
  }, [sync]);
  return <HealthAccessoryPage />;
}

function WatchHistoryControl() {
  const { syncHistory, syncing } = useWearable();
  const [finished, setFinished] = useState(0);
  return (
    <>
      <IonButton size="small" disabled={syncing} onClick={async () => {
        await syncHistory();
        setFinished(count => count + 1);
      }}>Volcar historial QA</IonButton>
      <output>Volcados QA: {finished}</output>
    </>
  );
}

function DeviceFixture() {
  const { authLoading, flow, screen, user, navigate, logout } = useApp();
  if (authLoading) return <p role="status">Cargando sesión QA</p>;
  if (flow !== "app") return <div className="app-shell"><LoginPage /></div>;

  return (
    <div className="app-shell">
      <nav aria-label="Controles QA">
        <IonButton size="small" onClick={() => navigate("home")}>Dispositivo QA</IonButton>
        <IonButton size="small" onClick={() => navigate("wellness-privacy")}>Privacidad QA</IonButton>
        <IonButton size="small" onClick={() => navigate("wellness-vitals")}>Vitales QA</IonButton>
        <IonButton size="small" onClick={logout}>Salir QA</IonButton>
        {watch && screen === "home" && <WatchHistoryControl />}
      </nav>
      {screen === "wellness-vitals" ? <SensitiveDataScreen><WellnessVitals /></SensitiveDataScreen>
        : screen === "wellness-privacy" ? <WellnessPrivacy />
          : watch ? <WearablePage /> : <HealthScreen key={user.id} />}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <IonApp>
      <QueryClientProvider client={query}>
        <AppProvider onResetSessionCache={() => query.clear()}>
          {watch
            ? <WearableProvider><DeviceFixture /></WearableProvider>
            : <HealthProvider><DeviceFixture /></HealthProvider>}
        </AppProvider>
      </QueryClientProvider>
    </IonApp>
  </I18nProvider>,
);
