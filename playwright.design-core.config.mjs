import { defineConfig } from "playwright/test";

// Lane design-core: capturas de Inicio, Nutrición, Ejercicio y Protocolo en WebKit iPhone.
const localUrl = "http://127.0.0.1:41763";
const iphone = (width, height) => ({
  viewport: { width, height },
  deviceScaleFactor: 3,
  hasTouch: true,
});

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["design-core-visual.spec.mjs"],
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  use: { baseURL: localUrl, trace: "retain-on-failure" },
  projects: [
    { name: "webkit-375", use: { browserName: "webkit", ...iphone(375, 812) } },
    { name: "webkit-390", use: { browserName: "webkit", ...iphone(390, 844) } },
    { name: "webkit-320", use: { browserName: "webkit", ...iphone(320, 568) } },
    { name: "webkit-430", use: { browserName: "webkit", ...iphone(430, 932) } },
  ],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 41763 --strictPort",
    url: localUrl,
    reuseExistingServer: true,
    env: {
      VITE_WELLNESS_VITALS_API_ENABLED: "false",
      VITE_PAID_WELCOME_LINK_ORIGIN: localUrl,
      VITE_WELLNESS_CONSENT_GATE: "on",
    },
  },
});
