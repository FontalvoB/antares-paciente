import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@ionic/react/css/core.css";
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";
import "@ionic/react/css/padding.css";
import "@ionic/react/css/flex-utils.css";
import "@ionic/react/css/display.css";
import "./theme/variables.css";
import "./theme/global.css";
import "./theme/medical-sources.css";
import { applyTabletLayoutClass } from "./utils/viewport";
import App from "./App.tsx";
import { startAnalytics } from "./services/analytics/analytics-service";

applyTabletLayoutClass();
// KAN-177: despacho de la cola de analítica (inicio, red, primer/segundo plano).
startAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
