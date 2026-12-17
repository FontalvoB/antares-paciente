// AWA-218 «Tus puntos»: entradas (estrella de Inicio y «Tu constancia») y los
// estados ideal, parcial (libro anterior con 500), vacío y error. Fixture
// local, sin datos reales. Corre con la configuración iosui:
//   IOSUI_PORT=41918 npx playwright test -c playwright.iosui.config.mjs e2e/awa218-points.spec.mjs
// IOSUI_SHOTS=<carpeta> guarda capturas; IOSUI_TEXT=200 las hace con texto grande.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";
import { installProtocolScenario } from "./fixtures/protocol-states.mjs";

const SHOTS = process.env.IOSUI_SHOTS;
const TEXT200 = process.env.IOSUI_TEXT === "200";
const IOS_INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

async function shot(page, name, { at } = {}) {
  if (at) await page.locator(at).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(500);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const [size, scheme] = test.info().project.name.split("-");
  await page.screenshot({
    path: `${SHOTS}/points-${name}-${size}-${scheme}${TEXT200 ? "-text200" : ""}.png`,
    animations: "disabled",
  });
}

const isoInBogota = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(Date.now() + offsetDays * 86_400_000));

/** Asiento del libro anterior a mediodía de Bogotá del día dado. */
const entry = (id, offsetDays, reason, amount) =>
  ({ id, amount, balanceAfter: 0, awardedAt: `${isoInBogota(offsetDays)}T17:00:00Z`, reason });

const LEGACY = [
  entry(1, 0, "NUTRITION_MEAL_COMPLETE", 5),
  entry(2, 0, "NUTRITION_MEAL_COMPLETE", 5),
  entry(3, -1, "NUTRITION_HYDRATION", 3),
  entry(4, -2, "CHALLENGE_DONE", 0),
];

async function open(page, baseURL, scenario, legacy) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  await installProtocolScenario(page, scenario);
  const calls = { legacy: 0 };
  await page.route("**/api/v1/people/me/protocol-rewards/legacy-history**", (route) => {
    calls.legacy += 1;
    return typeof legacy === "function" ? legacy(route, calls.legacy) : route.fulfill({ json: legacy });
  });
  // Aviso de primera vez de Vita: ya visto, para que no tape la cabecera.
  await page.addInitScript(() => localStorage.setItem("vita.orb.hint.v1", "1"));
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
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible({ timeout: 20_000 });
  const bubble = page.getByRole("button", { name: "Descartar aviso de Vita" });
  if (await bubble.isVisible().catch(() => false)) await bubble.click();
  return calls;
}

const pointsHeading = (page) => page.getByRole("heading", { name: "Tus puntos", level: 1 });

async function size(locator) {
  const box = await locator.boundingBox();
  return { width: box?.width ?? 0, height: box?.height ?? 0 };
}

test("ideal: la estrella abre «Tus puntos» con saldo, racha, nivel e historial", async ({ page, baseURL }) => {
  await open(page, baseURL, "racha", LEGACY);
  const star = page.locator(".hm2-toolbar").getByRole("button", { name: "Puntos 4.210. Ver detalle", exact: true });
  await expect(star).toBeVisible();
  expect((await size(star)).height).toBeGreaterThanOrEqual(43.9);
  // Misma línea que los botones redondos de la cabecera.
  const middles = await page.locator(".hm2-toolbar > ion-button").evaluateAll((nodes) =>
    nodes.map((node) => { const r = node.getBoundingClientRect(); return (r.top + r.bottom) / 2; }));
  expect(middles.length).toBeGreaterThanOrEqual(2);
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(2);
  await star.click();

  await expect(pointsHeading(page)).toBeVisible();
  const hero = page.locator(".pt-hero");
  await expect(hero.getByText("4.210 puntos", { exact: true })).toBeAttached();
  await expect(hero.locator(".pt-balance-value")).toHaveText("4.210");
  await expect(hero.getByText("23 días de constancia")).toBeVisible();
  await expect(hero.getByText("Nivel 4 · Disciplinado")).toBeVisible();
  await expect(hero.locator(".pt-next")).toContainText("Te faltan 790 puntos para el nivel 5.");
  await expect(hero.locator(".pt-next")).toContainText("Al ritmo de los últimos 7 días");
  await expect(page.getByRole("tab", { name: "Historial" })).toHaveAttribute("aria-selected", "true");
  await shot(page, "ideal");

  // Historial: hoy primero, con comidas del libro anterior; sin el asiento en cero.
  const days = page.locator(".pt-day");
  await expect(days.first().locator(".pt-day-head")).toContainText("Hoy");
  await expect(days.first()).toContainText("Comida registrada");
  await expect(days.first()).toContainText("×2");
  await expect(days.nth(1)).toContainText("Hidratación");
  await expect(page.getByText("Programa anterior")).toHaveCount(0);
  await expect(page.locator(".pt-amount").filter({ hasText: /^\+0$|^-/ })).toHaveCount(0);
  await expect(page.locator(".pt-week")).toContainText("Últimos 7 días:");
  await shot(page, "historial", { at: ".pt-tabs-bar" });

  // Cómo ganar: acciones sin montos fijos; la cifra solo si ya pasó.
  await page.locator('ion-segment-button[value="earn"]').click();
  await expect(page.locator(".pt-earn-row").filter({ hasText: "Completa cada paso de tu protocolo" })).toContainText("La última vez sumó +");
  await expect(page.locator(".pt-earn-row").filter({ hasText: "Abre el cofre del día" })).toContainText("La última vez sumó +30");
  await expect(page.locator(".pt-earn-row").filter({ hasText: "Registra una comida" })).toContainText("La última vez sumó +5");
  await expect(page.getByText("Tus puntos no bajan nunca.")).toBeVisible();
  await shot(page, "como-ganar", { at: ".pt-tabs-bar" });

  // Niveles: escala actual (1..7), el de la persona marcado.
  await page.locator('ion-segment-button[value="levels"]').click();
  const levels = page.locator(".pt-level-row");
  await expect(levels).toHaveCount(7);
  await expect(page.locator('.pt-level-row[aria-current="step"]')).toContainText("Nivel 4 · Disciplinado");
  await expect(page.locator('.pt-level-row[aria-current="step"]')).toContainText("Tu nivel");
  await expect(page.locator(".pt-level-row.is-done")).toHaveCount(3);
  await expect(levels.last()).toContainText("Desde 12.000 puntos");
  await shot(page, "niveles", { at: ".pt-tabs-bar" });

  // Volver regresa a Inicio.
  await page.getByRole("button", { name: "Volver a Inicio", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible();
});

test("entrada desde «Tu constancia» de Protocolo", async ({ page, baseURL }) => {
  await open(page, baseURL, "racha", LEGACY);
  await page.getByRole("button", { name: "Ver todo en Explorar", exact: true }).click();
  await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ }).first().click();
  await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
  const link = page.locator(".pr-streak").getByRole("button", { name: "Ver puntos y niveles", exact: true });
  await link.scrollIntoViewIfNeeded();
  expect((await size(link)).height).toBeGreaterThanOrEqual(43.9);
  await shot(page, "protocolo-enlace");
  await link.click();
  await expect(pointsHeading(page)).toBeVisible();
});

test("parcial: si el libro anterior falla, el protocolo se ve y se puede reintentar", async ({ page, baseURL }) => {
  const calls = await open(page, baseURL, "racha", (route, n) =>
    n === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: LEGACY }));
  await page.locator(".hm2-toolbar .hm2-stat").click();
  await expect(pointsHeading(page)).toBeVisible();
  const notice = page.locator(".pt-partial");
  await expect(notice).toContainText("No pudimos cargar tus comidas e hidratación. Lo demás está al día.");
  await expect(page.locator(".pt-day").first()).toContainText("Ejercicio");
  await expect(page.getByText("Comida registrada")).toHaveCount(0);
  await shot(page, "parcial");
  await notice.getByRole("button", { name: "Reintentar" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator(".pt-day").first()).toContainText("Comida registrada");
  expect(calls.legacy).toBe(2);
});

test("vacío: sin puntos en 30 días, invita a empezar el protocolo", async ({ page, baseURL }) => {
  await open(page, baseURL, "inicio", []);
  // Con saldo 0 la estrella existe igual: el saldo es un número.
  await page.locator(".hm2-toolbar .hm2-stat").click();
  await expect(pointsHeading(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aún no sumas puntos en estos 30 días" })).toBeVisible();
  await expect(page.locator(".pt-hero")).toContainText("Nivel 1 · Principiante");
  await expect(page.locator(".pt-hero")).toContainText("Te faltan 500 puntos para el nivel 2.");
  await expect(page.locator(".pt-streak")).toHaveCount(0);
  await shot(page, "vacio");
  await page.getByRole("button", { name: "Empieza tu protocolo de hoy" }).click();
  await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
});

test("cargando: mientras llega el saldo se ve un esqueleto, no un spinner", async ({ page, baseURL }) => {
  await open(page, baseURL, "racha", LEGACY);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/v1/people/me/protocol-rewards", async (route) => { await held; await route.fallback(); });
  await page.locator(".hm2-toolbar .hm2-stat").click();
  await expect(pointsHeading(page)).toBeVisible();
  const loading = page.getByRole("status", { name: "Cargando tus puntos…" });
  await expect(loading).toHaveAttribute("aria-busy", "true");
  await expect(loading.locator(".ui-skeleton")).toHaveCount(4);
  await expect(page.locator("ion-spinner")).toHaveCount(0);
  await shot(page, "cargando");
  release();
  await expect(page.locator(".pt-hero")).toContainText("Nivel 4 · Disciplinado");
});

test("error: si el saldo no carga, se explica y se puede reintentar", async ({ page, baseURL }) => {
  await open(page, baseURL, "racha", LEGACY);
  let fail = true;
  await page.route("**/api/v1/people/me/protocol-rewards", (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await page.locator(".hm2-toolbar .hm2-stat").click();
  await expect(pointsHeading(page)).toBeVisible();
  const alert = page.getByRole("alert").filter({ hasText: "No pudimos cargar tus puntos" });
  await expect(alert).toBeVisible();
  await shot(page, "error");
  fail = false;
  await alert.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator(".pt-hero")).toContainText("Nivel 4 · Disciplinado");
});
