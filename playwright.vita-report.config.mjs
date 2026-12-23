import { defineConfig } from "playwright/test";

// Reporte de respuestas de Vita: API simulada, sin cuentas ni backend reales.
const localUrl = "http://127.0.0.1:41763";
const phone = (width, height, colorScheme) => ({
  browserName: "chromium", viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, colorScheme,
});

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["vita-report.spec.mjs"],
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: localUrl, trace: "retain-on-failure" },
  projects: [
    { name: "390-light", use: phone(390, 844, "light") },
    { name: "390-dark", use: phone(390, 844, "dark") },
    { name: "320-light", use: phone(320, 568, "light") },
    { name: "320-dark", use: phone(320, 568, "dark") },
  ],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 41763 --strictPort",
    url: localUrl,
    timeout: 120_000,
    reuseExistingServer: true,
    env: { VITE_WELLNESS_VITALS_API_ENABLED: "false", VITE_PAID_WELCOME_LINK_ORIGIN: localUrl },
  },
});
