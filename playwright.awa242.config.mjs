import { defineConfig } from "playwright/test";

// AWA-242: indicador de «Hey Vita» con el plugin nativo simulado.
const localUrl = "http://127.0.0.1:41762";
const iphone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 3, hasTouch: true });

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["awa242-hey-vita.spec.mjs"],
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: localUrl, trace: "retain-on-failure" },
  projects: [
    { name: "chromium-375", use: { browserName: "chromium", ...iphone(375, 812) } },
    { name: "chromium-402", use: { browserName: "chromium", ...iphone(402, 874) } },
  ],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 41762 --strictPort",
    url: localUrl,
    reuseExistingServer: true,
    env: { VITE_WELLNESS_VITALS_API_ENABLED: "false", VITE_PAID_WELCOME_LINK_ORIGIN: localUrl },
  },
});
