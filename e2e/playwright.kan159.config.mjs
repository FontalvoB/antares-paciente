import { fileURLToPath } from "node:url";
import { defineConfig } from "playwright/test";

const external = process.env.COP_KAN159_APP_URL;
const baseURL = new URL(external ?? "http://127.0.0.1:53159").origin;
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname))
  throw new Error("KAN-159 requiere una app local.");

export default defineConfig({
  testDir: ".",
  testMatch: "kan159-vitals.spec.mjs",
  outputDir: "../test-results/kan159",
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL,
    actionTimeout: 10_000,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium" }, { name: "webkit", use: { browserName: "webkit" } }],
  webServer: external ? undefined : {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    command: "npm run dev -- --host 127.0.0.1 --port 53159 --strictPort",
    url: baseURL,
    env: { VITE_WELLNESS_VITALS_API_ENABLED: process.env.COP_KAN159_API_URL ? "true" : "false" },
    reuseExistingServer: false,
  },
});
