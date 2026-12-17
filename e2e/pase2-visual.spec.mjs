// Pase 2 · auditoría visual (no es regresión): recorre las pantallas del Pase 2
// con el fixture local y guarda capturas a 375 y 390 en PASE2_SHOTS.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const SHOTS = process.env.PASE2_SHOTS;
const STEPS = (process.env.PASE2_STEPS ?? "exercise,protocol,vita").split(",");
const IOS_INSETS = { top: 47, bottom: 34, left: 0, right: 0 };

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
  if (overflow.length) console.log(`[${test.info().project.name}] ${name} overflow:`, overflow);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

async function scroll(page, px) {
  await page.evaluate((y) => {
    const els = [...document.querySelectorAll("*")].filter((el) => el.scrollHeight > el.clientHeight + 30 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.getBoundingClientRect().height > 200);
    els.sort((a, b) => b.clientHeight - a.clientHeight)[0]?.scrollBy(0, y);
  }, px);
}

/** En el fixture local se acepta el consentimiento de datos sensibles si aparece. */
async function consent(page) {
  const gate = page.getByRole("heading", { name: "Datos sensibles" });
  if (!(await gate.isVisible().catch(() => false))) return;
  await page.getByText(/Acepto el uso de mis datos sensibles/).first().click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.waitForTimeout(1200);
}

async function home(page) {
  const dock = page.locator(".hm2-dock").getByRole("button", { name: "Inicio" });
  if (await dock.isVisible().catch(() => false)) await dock.click();
  else await page.getByRole("button", { name: /Inicio/ }).first().click();
  await page.waitForTimeout(1000);
}

test.beforeEach(async ({ page, baseURL }) => {
  if (test.info().project.use.browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  }
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota", supplements: STEPS.includes("supplements") });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible({ timeout: 20_000 });
});

test("Pase 2 · capturas", async ({ page }) => {
  test.setTimeout(120_000);
  await shot(page, "00-home");
  if (STEPS.includes("exercise")) {
    await page.locator(".hm2-dock").getByRole("button", { name: "Ejercicio" }).click();
    await page.waitForTimeout(1500);
    await consent(page);
    await shot(page, "10-ejercicio");
    await scroll(page, 450); await shot(page, "11-ejercicio-scroll");
    await scroll(page, 700); await shot(page, "12-ejercicio-end");
    await home(page);
  }
  if (STEPS.includes("protocol")) {
    await page.getByRole("button", { name: "Ver todo en Explorar", exact: true }).click();
    await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ }).first().click();
    await page.waitForTimeout(1500);
    await consent(page);
    await shot(page, "20-protocolo");
    await scroll(page, 450); await shot(page, "21-protocolo-scroll");
    await home(page);
  }
  if (STEPS.includes("supplements")) {
    const supplements = page.locator('[data-patient-screen="wellness-supplements"]');
    const register = page.locator('[data-patient-screen="wellness-supplements-new"]');
    await page.locator('[data-quick="supplements"]').click();
    await expect(supplements.getByRole("heading", { name: "Suplementos", exact: true })).toBeVisible();
    await shot(page, "40-suplementos");
    await scroll(page, 400); await shot(page, "41-suplementos-scroll");
    // Vacío: CTA de bienvenida; con suplementos: «Agregar» de la cabecera.
    await supplements.getByRole("button", { name: /^Agregar (mi primer )?suplemento$/ }).first().click();
    await expect(register.getByRole("heading", { name: "Registrar suplemento", exact: true })).toBeVisible();
    await shot(page, "42-registrar");
    await register.getByRole("button", { name: "Volver a Suplementos", exact: true }).click();
    await supplements.getByRole("button", { name: "Volver a Inicio", exact: true }).click();
    await expect(page.locator('[data-patient-screen="home"]')).toBeVisible();
  }
  if (STEPS.includes("diet")) {
    await page.locator(".hm2-dock").getByRole("button", { name: "Nutrición" }).click();
    await page.waitForTimeout(1500);
    await shot(page, "50-nutricion");
  }
  if (STEPS.includes("vita")) {
    await page.getByRole("button", { name: "Abrir conversación con Vita" }).first().click();
    await page.waitForTimeout(1500);
    await shot(page, "30-vita");
    await scroll(page, 400); await shot(page, "31-vita-scroll");
  }
});
