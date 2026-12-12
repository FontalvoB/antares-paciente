// Base común de los scripts de QA manual (`node e2e/wellness-*.mjs`).
// Recorren la app actual en Chromium con tamaño de iPhone y la API sintética de
// `installFixture` (kan173), sin cuentas ni datos reales.
//
//   COP_E2E_APP_URL   app servida por Vite (por defecto http://127.0.0.1:5181)
//   COP_E2E_OUTPUT    carpeta de capturas y resultados (por defecto, temporal)
//   COP_E2E_WIDTH     un solo ancho (por defecto 390 y 320)
//
// Vite debe arrancar como el de playwright.kan161.config.mjs:
//   VITE_WELLNESS_VITALS_API_ENABLED=false VITE_WELLNESS_CONSENT_GATE=on \
//   VITE_PAID_WELCOME_LINK_ORIGIN=http://127.0.0.1:5181 \
//   npx vite --host 127.0.0.1 --port 5181 --strictPort
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "playwright/test";

export { expect };
export const origin = process.env.COP_E2E_APP_URL ?? "http://127.0.0.1:5181";
export const widths = process.env.COP_E2E_WIDTH ? [Number(process.env.COP_E2E_WIDTH)] : [390, 320];

export function outputDir(name) {
  const dir = process.env.COP_E2E_OUTPUT ?? join(tmpdir(), name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Ejecuta `flow` por ancho; guarda `<name>-results.json` y sale con código 1 si algo falla. */
export async function runWidths(name, flow) {
  const out = outputDir(name);
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const width of widths) {
      const context = await browser.newContext({
        viewport: { width, height: width <= 320 ? 693 : 844 },
        deviceScaleFactor: 2,
        hasTouch: true,
        isMobile: true,
        locale: "es-CO",
        timezoneId: "America/Bogota",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      page.setDefaultNavigationTimeout(180_000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const shot = async (label) => {
        await page.waitForTimeout(350);
        await page.screenshot({ path: join(out, `${label}-${width}.png`) });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        assert.equal(overflow, false, `desborde horizontal en ${label} (${width}px)`);
      };
      const started = Date.now();
      try {
        const extra = await flow({ page, context, width, shot });
        assert.deepEqual(errors, [], "errores de JavaScript en la página");
        results.push({ width, result: "passed", ms: Date.now() - started, ...extra });
        console.log(`PASS ${name} ${width}px`);
      } catch (error) {
        results.push({ width, result: "failed", error: String(error).slice(0, 900), errors: errors.slice(0, 5) });
        await page.screenshot({ path: join(out, `failure-${width}.png`), fullPage: true }).catch(() => {});
        console.log(`FAIL ${name} ${width}px: ${String(error).split("\n")[0]}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, `${name}-results.json`), JSON.stringify(results, null, 2));
  console.log(`Capturas y resultados en ${out}`);
  if (results.some((entry) => entry.result === "failed")) process.exitCode = 1;
}

/** Cierra la burbuja contextual de Vita si está abierta (puede tapar el pie). */
export async function dismissVita(page) {
  const bubble = page.getByRole("button", { name: "Descartar aviso de Vita" });
  if (await bubble.isVisible().catch(() => false)) await bubble.click();
}

/** Barra inferior: Inicio, Nutrición, Vita, Ejercicio y Perfil. */
export function dock(page) {
  return page.locator(".hm2-dock");
}

/** Volver con el botón nombrado de la pantalla o, si no lo tiene, con el chevron del shell. */
export async function back(page, label) {
  const named = page.getByRole("button", { name: label, exact: true });
  if (await named.count()) return named.first().click();
  return page.locator(".ui-back").first().click();
}
