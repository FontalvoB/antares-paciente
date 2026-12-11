// Lane design-core · auditoría visual (no es regresión): recorre Inicio, Nutrición,
// Ejercicio y Protocolo con el fixture local y guarda capturas en DC_SHOTS.
// Además mide overflow horizontal y errores de consola en cada parada.
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const SHOTS = process.env.DC_SHOTS;
const STEPS = (process.env.DC_STEPS ?? "home,diet,exercise,protocol").split(",");
const report = [];

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

async function shot(page, name) {
  await page.waitForTimeout(700);
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    return [...document.querySelectorAll("body *")].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || r.right <= vw + 1) return false;
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= vw + 1) return false;
      }
      return getComputedStyle(el).position !== "fixed";
    }).map((el) => el.className?.toString?.().slice(0, 40) || el.tagName).slice(0, 5);
  });
  report.push({ name, overflow });
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

/** Desplaza el contenedor con scroll más alto de la vista activa. */
async function scroll(page, px) {
  await page.evaluate(async (y) => {
    // Inicio usa ion-content (scroll en shadow DOM); el resto, contenedores propios.
    const contents = [...document.querySelectorAll("ion-content")].filter((c) => c.offsetParent !== null && c.getBoundingClientRect().height > 300);
    for (const c of contents) {
      const inner = await c.getScrollElement?.();
      if (inner && inner.scrollHeight > inner.clientHeight + 30) { inner.scrollBy(0, y); return; }
    }
    const els = [...document.querySelectorAll("*")].filter((el) => el.scrollHeight > el.clientHeight + 30 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.getBoundingClientRect().height > 200 && el.offsetParent !== null);
    els.sort((a, b) => b.clientHeight - a.clientHeight)[0]?.scrollBy(0, y);
  }, px);
  // Deja asentar animaciones de entrada/salida ligadas al scroll (tira fijada).
  await page.waitForTimeout(600);
}

async function consent(page) {
  const gate = page.getByRole("heading", { name: "Datos sensibles" });
  if (!(await gate.isVisible().catch(() => false))) return;
  await page.getByText(/Acepto el uso de mis datos sensibles/).first().click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.waitForTimeout(1200);
}

async function dock(page, name) {
  await page.locator(".hm2-dock").getByRole("button", { name }).click();
  await page.waitForTimeout(1500);
  await consent(page);
}

test.beforeEach(async ({ page, baseURL }) => {
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  await page.goto("/?ionic:mode=ios");
  await expect(page.getByRole("heading", { level: 1, name: /Ana/ })).toBeVisible({ timeout: 30_000 });
});

test("design-core · capturas", async ({ page }) => {
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 160)}`));
  if (STEPS.includes("home")) {
    await shot(page, "00-inicio");
    for (let i = 1; i <= 4; i++) { await scroll(page, 600); await shot(page, `0${i}-inicio-scroll`); }
  }
  if (STEPS.includes("diet")) {
    await dock(page, "Nutrición");
    await page.locator("ion-segment-button.wl-diet-tab, .wl-diet-tabs ion-segment-button").filter({ hasText: "Hoy" }).first().click();
    await page.waitForTimeout(800);
    await shot(page, "10-nutricion-hoy");
    await scroll(page, 600); await shot(page, "11-nutricion-hoy-scroll");
    await scroll(page, 900); await shot(page, "12-nutricion-hoy-end");
    await page.locator("ion-segment-button.wl-diet-tab, .wl-diet-tabs ion-segment-button").filter({ hasText: "Plan" }).first().click();
    await page.waitForTimeout(1000);
    await shot(page, "13-nutricion-plan");
    await scroll(page, 600); await shot(page, "14-nutricion-plan-scroll");
    await page.locator("ion-segment-button.wl-diet-tab, .wl-diet-tabs ion-segment-button").filter({ hasText: "Historial" }).first().click();
    await page.waitForTimeout(1000);
    await shot(page, "15-nutricion-historial");
    await scroll(page, 600); await shot(page, "16-nutricion-historial-scroll");
    await page.locator("ion-segment-button.wl-diet-tab, .wl-diet-tabs ion-segment-button").filter({ hasText: "Hoy" }).first().click();
  }
  if (STEPS.includes("exercise")) {
    await dock(page, "Ejercicio");
    await shot(page, "20-ejercicio");
    await scroll(page, 600); await shot(page, "21-ejercicio-scroll");
    await scroll(page, 900); await shot(page, "22-ejercicio-end");
    await scroll(page, -3000);
    await page.locator(".wx-start ion-button").first().click();
    await page.waitForTimeout(1200);
    await shot(page, "23-ejercicio-sesion");
    await page.locator(".wx-tech summary").first().click();
    await scroll(page, 500); await shot(page, "24-ejercicio-tecnica");
    await scroll(page, -3000);
    await page.locator("ion-button.wx-back").first().click();
    await page.waitForTimeout(1000);
  }
  if (STEPS.includes("protocol")) {
    await dock(page, "Inicio");
    await page.getByRole("button", { name: "Ver todo", exact: true }).click();
    await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ }).first().click();
    await page.waitForTimeout(1500);
    await consent(page);
    await shot(page, "30-protocolo");
    await scroll(page, 600); await shot(page, "31-protocolo-scroll");
    await scroll(page, 900); await shot(page, "32-protocolo-end");
    // Fixture local (sin backend): marca un paso para ver el estado «hecho».
    await scroll(page, -3000);
    await page.locator(".wp-steps-p2 li.is-next ion-button.wp-primary").first().click();
    await page.waitForTimeout(1500);
    await scroll(page, 300); await shot(page, "33-protocolo-hecho");
  }
  report.push({ consoleErrors: errors });
  if (SHOTS) writeFileSync(`${SHOTS}/${test.info().project.name}-report.json`, JSON.stringify(report, null, 2));
});
