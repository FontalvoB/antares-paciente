// Capturas del Protocolo en cada estado del UX_MAP (fixture local, sin datos
// reales). Misma convención de nombres que ios-ui-shots.spec.mjs:
//   protocol-<escenario>[-<vista>][-<tag>]-<large|small>-<light|dark>[-text200].png
// IOSUI_SCENARIOS limita los escenarios (coma); por defecto, todos.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";
import { installProtocolScenario, PROTOCOL_SCENARIOS } from "./fixtures/protocol-states.mjs";

const SHOTS = process.env.IOSUI_SHOTS;
const TAG = process.env.IOSUI_TAG ? `-${process.env.IOSUI_TAG}` : "";
const TEXT200 = process.env.IOSUI_TEXT === "200";
const ONLY = process.env.IOSUI_SCENARIOS?.split(",");
const IOS_INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

async function shot(page, name) {
  await page.waitForTimeout(500);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const [size, scheme] = test.info().project.name.split("-");
  await page.screenshot({ path: `${SHOTS}/protocol-${name}${TAG}-${size}-${scheme}${TEXT200 ? "-text200" : ""}.png` });
}

async function scrollTo(page, selector) {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
}

async function open(page, baseURL, scenario) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  await installProtocolScenario(page, scenario);
  if (TEXT200) {
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = "html { font-size: 200% !important; }";
        document.head.append(style);
      });
    });
  }
  if (process.env.IOSUI_DEBUG) page.on("request", (r) => r.url().includes("/api/") && console.log("REQ", r.method(), new URL(r.url()).pathname));
  await page.goto("/");
  await enterProtocol(page);
}

async function enterProtocol(page) {
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Ver todo en Explorar", exact: true }).click();
  await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ }).first().click();
  await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
  await page.waitForTimeout(1200);
  // Cierra la burbuja de Vita para que no tape el contenido de la captura.
  const bubble = page.getByRole("button", { name: "Descartar aviso de Vita" });
  if (await bubble.isVisible().catch(() => false)) await bubble.click();
}

for (const scenario of PROTOCOL_SCENARIOS.filter((name) => !ONLY || ONLY.includes(name))) {
  test(`protocolo · ${scenario}`, async ({ page, baseURL }) => {
    await open(page, baseURL, scenario);
    if (scenario === "lento") {
      await expect(page.getByRole("status", { name: "Cargando tu protocolo" })).toBeVisible();
      await shot(page, scenario);
      return;
    }
    await page.waitForTimeout(800);
    await shot(page, scenario);
    if (scenario === "error") return;
    await scrollTo(page, ".pr-day");
    await shot(page, `${scenario}-lista`);
    await scrollTo(page, ".pr-streak");
    await shot(page, `${scenario}-constancia`);

    if (scenario === "parcial") {
      // Fila hecha desplegada + porqué del paso actual.
      await scrollTo(page, ".pr-day");
      await page.locator(".pr-step.is-done button.pr-step-row").nth(1).click();
      await shot(page, "parcial-fila");
      await scrollTo(page, ".pr-focus");
      await page.getByRole("button", { name: "¿Por qué importa?" }).click();
      await shot(page, "parcial-porque");
      // Elegir el estado de ánimo completa el paso: el cofre queda listo.
      await page.locator(".pr-focus").getByRole("button", { name: "Bien" }).click();
      await expect(page.getByRole("heading", { name: "Tu cofre está listo" }).first()).toBeVisible();
      await scrollTo(page, ".pr-header");
      await shot(page, "parcial-tras-emocional");
    }
    if (scenario === "parcial") {
      await scrollTo(page, ".pr-vita");
      await shot(page, "vita");
      await page.locator(".pr-vita").getByRole("button", { name: "Pregúntale a Vita" }).click();
      await expect(page.getByRole("dialog").first()).toBeVisible();
      await shot(page, "vita-abierta");
      await page.keyboard.press("Escape");
    }
    if (scenario === "racha") {
      // nextLevelAt: 4.210 de 5.000 puntos → faltan 790 para el nivel 5.
      await scrollTo(page, ".pr-level");
      await expect(page.locator(".pr-level")).toContainText("Faltan 790 puntos para el nivel 5");
      await shot(page, "nivel");
    }
    if (scenario === "mantenimiento") {
      await expect(page.locator(".pr-level")).toHaveCount(0);
    }
    if (scenario === "racha") {
      await scrollTo(page, ".pr-vita");
      await shot(page, "vita");
      await scrollTo(page, ".pr-legal");
      await page.getByRole("button", { name: "Ver aviso" }).click();
      await shot(page, "aviso");
    }
    if (scenario === "sin-conexion") {
      await page.context().setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event("offline")));
      await expect(page.locator(".pr-plan-notice.is-offline")).toBeVisible();
      await shot(page, "sin-conexion-aviso");
    }
    if (["bloqueado", "pausa", "mantenimiento"].includes(scenario)) {
      await expect(page.locator(".pr-plan-notice")).toBeVisible();
    }
    if (scenario === "bloqueado") {
      // Sin excepción manual: Dieta solo se cumple desde su módulo.
      await expect(page.locator(".pr-focus").getByRole("button", { name: "Ya lo hice" })).toHaveCount(0);
    }
    if (scenario === "descarga") {
      await expect(page.locator(".pr-vita-text")).toContainText("descarga");
    }
    if (scenario === "cerrado-parcial") {
      await expect(page.locator(".pr-focus ion-button.pr-primary-btn")).toHaveText(/Ver cierre del día/);
      await expect(page.locator(".pr-step.is-next")).toHaveCount(0);
    }
    if (scenario === "sin-motor") {
      await scrollTo(page, ".pr-focus");
      await page.locator(".pr-focus").getByRole("button", { name: "Ya lo hice" }).click();
      await shot(page, "sin-motor-confirmar");
      await page.locator(".pr-focus").getByRole("button", { name: "Sí, ya lo hice" }).click();
      await expect(page.getByText("2 de 5 pasos")).toBeVisible();
    }
    if (scenario === "cofre") await claimChest(page, "ahora");
  });
}

if (!ONLY || ONLY.includes("cofre")) {
  test("protocolo · cofre desde Tu día", async ({ page, baseURL }) => {
    await open(page, baseURL, "cofre");
    await claimChest(page, "dia");
  });
}

async function claimChest(page, origin) {
  const steps = [];
  const endpoint = "/api/v1/people/me/protocol-rewards/steps";
  page.on("request", request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === endpoint)
      steps.push(request.postDataJSON());
  });
  const focus = page.locator(".pr-focus");
  const row = page.locator(".pr-day .pr-step[aria-current=step]");
  if (origin === "dia") {
    const toggle = row.locator("button.pr-step-row");
    if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  const target = origin === "dia" ? row : focus;
  const action = target.locator("ion-button.pr-primary-btn").filter({ hasText: "Abrir cofre" });
  await expect(action).toHaveCount(1);
  const result = page.waitForResponse(response =>
    response.request().method() === "POST" && new URL(response.url()).pathname === endpoint);
  await action.click();
  const reward = await (await result).json();
  expect(reward.receipt).toMatchObject({ step: "chest", created: true, amount: 30 });
  expect(reward.balance).toBe(1105);
  await expect(focus.getByText("+30 puntos del cofre")).toBeVisible();
  await scrollTo(page, ".pr-header");
  await shot(page, origin === "dia" ? "cofre-dia-abierto" : "cofre-abierto");
  await page.locator(".hm2-dock, .patient-footer").getByRole("button", { name: "Inicio" }).first().click();
  await enterProtocol(page);
  await expect(focus.getByText("Cofre abierto hoy. Vuelve mañana.")).toBeVisible();
  await expect(focus.getByText("+30 puntos del cofre")).toBeVisible();
  await expect(page.locator("ion-button.pr-primary-btn").filter({ hasText: "Abrir cofre" })).toHaveCount(0);
  expect(steps).toEqual([{ step: "chest", localDate: reward.today.localDate }]);
}
