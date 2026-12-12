// Capturas de la UI iOS por módulo (agente builder). No es regresión: recorre
// las pantallas con el fixture local y guarda PNG con la convención de AGENTS.md:
//   <modulo>-<pantalla>[-<tag>]-<large|small>-<light|dark>[-text200].png
// Variables: IOSUI_SHOTS (carpeta), IOSUI_STEPS (home,protocol,diet,exercise),
// IOSUI_TAG (antes|despues; vacío en la auditoría), IOSUI_TEXT=200 (texto al 200 %).
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const SHOTS = process.env.IOSUI_SHOTS;
const STEPS = (process.env.IOSUI_STEPS ?? "home,protocol,diet,exercise").split(",");
const TAG = process.env.IOSUI_TAG ? `-${process.env.IOSUI_TAG}` : "";
const TEXT200 = process.env.IOSUI_TEXT === "200";
const IOS_INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

async function shot(page, module, screen, { full = false } = {}) {
  await page.waitForTimeout(600);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const [size, scheme] = test.info().project.name.split("-");
  const suffix = TEXT200 ? "-text200" : "";
  await page.screenshot({
    path: `${SHOTS}/${module}-${screen}${TAG}-${size}-${scheme}${suffix}.png`,
    fullPage: full,
  });
}

async function scroll(page, px) {
  await page.evaluate((y) => {
    const els = [...document.querySelectorAll("*")].filter(
      (el) =>
        el.scrollHeight > el.clientHeight + 30 &&
        /(auto|scroll)/.test(getComputedStyle(el).overflowY) &&
        el.getBoundingClientRect().height > 200,
    );
    els.sort((a, b) => b.clientHeight - a.clientHeight)[0]?.scrollBy(0, y);
  }, px);
}

async function consent(page) {
  const gate = page.getByRole("heading", { name: "Datos sensibles" });
  if (!(await gate.isVisible().catch(() => false))) return;
  await page.getByText(/Acepto el uso de mis datos sensibles/).first().click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.waitForTimeout(1200);
}

async function openProtocol(page) {
  await page.getByRole("button", { name: "Ver todo", exact: true }).click();
  await page
    .locator("ion-modal.hm2-explore-sheet")
    .getByRole("button", { name: /^Protocolo/ })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await consent(page);
}

async function home(page) {
  const dock = page.locator(".hm2-dock").getByRole("button", { name: "Inicio" });
  if (await dock.isVisible().catch(() => false)) await dock.click();
  else await page.getByRole("button", { name: /Inicio/ }).first().click();
  await page.waitForTimeout(1000);
}

test.beforeEach(async ({ page, baseURL }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  if (TEXT200) {
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = "html { font-size: 200% !important; }";
        document.head.append(style);
      });
    });
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible({
    timeout: 20_000,
  });
});

test("home", async ({ page }) => {
  test.skip(!STEPS.includes("home"));
  await shot(page, "home", "inicio");
  await scroll(page, 500);
  await shot(page, "home", "inicio-scroll");
});

test("protocol", async ({ page }) => {
  test.skip(!STEPS.includes("protocol"));
  await openProtocol(page);
  await shot(page, "protocol", "hoy");
  await shot(page, "protocol", "hoy-completo", { full: true });
  // Fila compacta desplegada.
  const row = page.locator(".wp-row-toggle").first();
  if (await row.isVisible().catch(() => false)) {
    await row.click();
    await shot(page, "protocol", "fila-abierta");
  }
  // Progreso parcial: marcar el siguiente paso dos veces.
  for (let i = 0; i < 2; i += 1) {
    const next = page.locator("li.is-next ion-button.wp-primary").first();
    if (!(await next.isVisible().catch(() => false))) break;
    await next.click();
    await page.waitForTimeout(900);
  }
  await scroll(page, -2000);
  await shot(page, "protocol", "parcial");
  // Los pasos restantes: el cofre queda listo (sin pulsarlo aún).
  const chest = page.getByRole("button", { name: "Abrir mi cofre" });
  for (let i = 0; i < 4 && !(await chest.isEnabled().catch(() => false)); i += 1) {
    await page.locator("li.is-next ion-button.wp-primary").first().click();
    await page.waitForTimeout(900);
  }
  await expect(chest).toBeEnabled();
  await scroll(page, -2000);
  await shot(page, "protocol", "cofre-listo", { full: true });
  await chest.click();
  const alert = page.locator("ion-alert");
  await expect(alert).toBeVisible();
  await shot(page, "protocol", "cofre-abierto");
  await alert.getByRole("button").first().click();
  await page.waitForTimeout(600);
  await shot(page, "protocol", "dia-completo", { full: true });
});

test("protocol-error", async ({ page }) => {
  test.skip(!STEPS.includes("protocol"));
  await page.route("**/api/v1/people/me/protocol-rewards", (route) =>
    route.fulfill({ status: 500, json: {} }),
  );
  await openProtocol(page);
  await shot(page, "protocol", "error");
});

test("home-protocol-entry", async ({ page }) => {
  test.skip(!STEPS.includes("protocol"));
  const entry = page.locator(".hm2-protocol").first();
  if (await entry.isVisible().catch(() => false)) {
    await entry.scrollIntoViewIfNeeded();
    await shot(page, "protocol", "entrada-inicio");
  }
});

test("diet", async ({ page }) => {
  test.skip(!STEPS.includes("diet"));
  await page.locator(".hm2-dock").getByRole("button", { name: "Nutrición" }).click();
  await page.waitForTimeout(1500);
  await consent(page);
  await shot(page, "nutrition", "hoy");
  await shot(page, "nutrition", "hoy-completo", { full: true });
  for (const tab of ["plan", "historial"]) {
    const button = page.locator(`#wl-diet-tab-${tab}`);
    await expect(button).toBeVisible();
    await button.click({ force: true });
    await expect(button).toHaveClass(/segment-button-checked/);
    await page.waitForTimeout(800);
    await shot(page, "nutrition", tab, { full: true });
  }
});

test("exercise", async ({ page }) => {
  test.skip(!STEPS.includes("exercise"));
  await page.locator(".hm2-dock").getByRole("button", { name: "Ejercicio" }).click();
  await page.waitForTimeout(1500);
  await consent(page);
  await shot(page, "exercise", "hoy");
  await shot(page, "exercise", "hoy-completo", { full: true });
  await home(page);
});
