import { defineConfig } from "playwright/test";

// AWA-199: pulido iOS de Nutrición y Cerrar el día en viewports de iPhone.
const localUrl = "http://127.0.0.1:41761";
const externalUrl = process.env.AWA199_APP_URL;
const iphone = (width, height) => ({
  viewport: { width, height },
  deviceScaleFactor: 3,
  hasTouch: true,
});

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["awa199-ios-polish.spec.mjs"],
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Los runners de CI y las pasadas en paralelo con builds son más lentos:
  // el margen evita falsos negativos por timeout, no relaja ninguna aserción.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: externalUrl ?? localUrl, trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium-390",
      use: { browserName: "chromium", ...iphone(390, 844) },
    },
    {
      name: "chromium-375",
      use: { browserName: "chromium", ...iphone(375, 812) },
    },
    { name: "webkit-390", use: { browserName: "webkit", ...iphone(390, 844) } },
    { name: "webkit-375", use: { browserName: "webkit", ...iphone(375, 812) } },
  ],
  webServer: externalUrl
    ? undefined
    : {
        command: "npm run dev -- --host 127.0.0.1 --port 41761 --strictPort",
        url: localUrl,
        reuseExistingServer: true,
        env: {
          VITE_WELLNESS_VITALS_API_ENABLED: "false",
          VITE_PAID_WELCOME_LINK_ORIGIN: localUrl,
          VITE_WELLNESS_CONSENT_GATE: "on",
        },
      },
});
