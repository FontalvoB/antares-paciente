import { defineConfig } from "playwright/test";

// Capturas de la UI iOS (agente builder): fixture local, sin datos reales.
// Tamaños de los simuladores dedicados: agent-large (iPhone 18 Pro Max, 440×956)
// y agent-small (iPhone 13 mini, 375×812). Claro y oscuro.
//   IOSUI_SHOTS=screenshots/2026-12-11/audit IOSUI_STEPS=home,protocol \
//   npx playwright test -c playwright.iosui.config.mjs
// IOSUI_PORT separa el servidor de cada builder (worktrees en paralelo).
const port = process.env.IOSUI_PORT ?? "41763";
const localUrl = `http://127.0.0.1:${port}`;
const iphone = (width, height, colorScheme) => ({
  browserName: "chromium",
  viewport: { width, height },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  colorScheme,
});

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["ios-ui-shots.spec.mjs", "protocol-states.spec.mjs", "nutrition-states.spec.mjs", "exercise-states.spec.mjs", "awa218-points.spec.mjs"],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: { baseURL: localUrl, trace: "off" },
  projects: [
    { name: "large-light", use: iphone(440, 956, "light") },
    { name: "large-dark", use: iphone(440, 956, "dark") },
    { name: "small-light", use: iphone(375, 812, "light") },
    { name: "small-dark", use: iphone(375, 812, "dark") },
    // 320 pt (zoom de pantalla en el iPhone chico): solo con IOSUI_NARROW=1.
    ...(process.env.IOSUI_NARROW ? [{ name: "narrow-light", use: iphone(320, 693, "light") }] : []),
  ],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: localUrl,
    reuseExistingServer: true,
    env: {
      VITE_WELLNESS_VITALS_API_ENABLED: "false",
      VITE_PAID_WELCOME_LINK_ORIGIN: localUrl,
      VITE_WELLNESS_CONSENT_GATE: "on",
    },
  },
});
