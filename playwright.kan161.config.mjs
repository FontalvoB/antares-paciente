import { defineConfig } from "playwright/test";

const localUrl = "http://127.0.0.1:41761";
const externalUrl = process.env.KAN161_APP_URL;

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["vitals-trend-availability.spec.mjs", "kan173-matrix.spec.mjs", "community-chrome.spec.mjs"],
  forbidOnly: Boolean(process.env.CI),
  // WebKit ha fallado intermitentemente al montar Perfil en el runner; un
  // reintento evita bloquear el upload automatico por un flake de navegador.
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: externalUrl ?? localUrl,
    viewport: { width: 390, height: 820 },
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: externalUrl ? undefined : {
    command: "npm run dev -- --host 127.0.0.1 --port 41761 --strictPort",
    url: localUrl,
    // This regression seeds the local ledger. Server-fed data has its own acceptance suite.
    env: {
      VITE_WELLNESS_VITALS_API_ENABLED: "false",
      VITE_PAID_WELCOME_LINK_ORIGIN: localUrl,
      // El servidor de E2E corre en desarrollo; forzamos el muro de producción.
      VITE_WELLNESS_CONSENT_GATE: "on",
    },
  },
});
