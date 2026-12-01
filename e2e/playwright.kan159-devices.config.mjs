import { fileURLToPath } from "node:url";
import { defineConfig } from "playwright/test";

const baseURL = "http://127.0.0.1:53165";

export default defineConfig({
  testDir: ".",
  testMatch: "kan159-device-sync.spec.mjs",
  outputDir: "../test-results/kan159-devices",
  timeout: 45_000,
  use: {
    baseURL,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium" }, { name: "webkit", use: { browserName: "webkit" } }],
  webServer: {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    command: "npm run dev -- --host 127.0.0.1 --port 53165 --strictPort",
    url: baseURL,
    env: {
      VITE_GATEWAY_BASE_URL: baseURL,
      VITE_HEALTH_ENABLED: "true",
      VITE_WEARABLE_ENABLED: "true",
      VITE_WELLNESS_VITALS_API_ENABLED: "true",
    },
    reuseExistingServer: false,
  },
});
