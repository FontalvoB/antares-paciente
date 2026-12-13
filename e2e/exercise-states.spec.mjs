// Capturas de Ejercicio en cada estado del UX_MAP (fixture local, sin datos
// reales). Misma convención de nombres que protocol-states.spec.mjs:
//   exercise-<escenario>[-<vista>][-<tag>]-<large|small>-<light|dark>[-text200].png
// IOSUI_SCENARIOS limita los escenarios (coma); por defecto, todos.
// IOSUI_ONLY_SHOTS=1 solo captura (sin aserciones del rediseño): útil para «antes».
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";
import { EXERCISE_SCENARIOS, installExerciseScenario } from "./fixtures/exercise-states.mjs";

const SHOTS = process.env.IOSUI_SHOTS;
const TAG = process.env.IOSUI_TAG ? `-${process.env.IOSUI_TAG}` : "";
const TEXT200 = process.env.IOSUI_TEXT === "200";
const ONLY = process.env.IOSUI_SCENARIOS?.split(",");
const ONLY_SHOTS = process.env.IOSUI_ONLY_SHOTS === "1";
const REDUCED = process.env.IOSUI_REDUCED === "1";
const IOS_INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

async function shot(page, name, { full = false } = {}) {
  await page.waitForTimeout(500);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const [size, scheme] = test.info().project.name.split("-");
  await page.screenshot({
    path: `${SHOTS}/exercise-${name}${TAG}-${size}-${scheme}${TEXT200 ? "-text200" : ""}.png`,
    fullPage: full,
  });
}

async function scrollTo(page, selector) {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
}

async function open(page, baseURL, scenario) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  if (REDUCED) await page.emulateMedia({ reducedMotion: "reduce" });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  await installExerciseScenario(page, scenario);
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
  await page.locator(".hm2-dock").getByRole("button", { name: "Ejercicio" }).click();
  await page.waitForTimeout(1200);
  // Consentimiento de datos sensibles: se pide la primera vez que se abre Ejercicio.
  const gate = page.getByRole("heading", { name: "Datos sensibles" });
  if (await gate.isVisible().catch(() => false)) {
    await page.getByText(/Acepto el uso de mis datos sensibles/).first().click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page.waitForTimeout(1500);
  }
  const tip = page.getByRole("button", { name: "Entendido", exact: true }).first();
  if (await tip.isVisible()) await tip.click();
}

for (const scenario of EXERCISE_SCENARIOS.filter((name) => !ONLY || ONLY.includes(name))) {
  test(`ejercicio · ${scenario}`, async ({ page, baseURL }) => {
    await open(page, baseURL, scenario);
    await shot(page, scenario);
    if (ONLY_SHOTS) {
      await shot(page, `${scenario}-completa`, { full: true });
      return;
    }
    if (scenario === "lento") {
      await expect(page.getByRole("status", { name: "Cargando tu sesión" })).toBeVisible();
      return;
    }
    if (["sin-plan", "bloqueado", "error"].includes(scenario)) {
      await expect(page.locator(".ex-state")).toBeVisible();
      return;
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // Una captura por sección presente, desde su borde superior.
    for (const [selector, name] of [[".ex-week", "semana"], [".ex-items", "ejercicios"], [".ex-roadmap", "progreso"]]) {
      if (await page.locator(selector).count()) {
        await scrollTo(page, selector);
        await shot(page, `${scenario}-${name}`);
      }
    }
    // Vita explica el porqué: why[] del Motor, la descarga o la fase.
    const vitaText = { pendiente: "dormiste 5,2 horas", descarga: "descarga", recuperacion: "movilidad", fuerza: "Adaptación" }[scenario];
    if (vitaText) {
      await expect(page.locator(".vita-speech-text")).toHaveCount(1);
      await expect(page.locator(".vita-speech-text")).toContainText(vitaText);
      await shot(page, scenario + "-vita");
      if (scenario !== "descarga") await page.getByRole("button", { name: "Descartar aviso de Vita" }).click();
    }
    if (scenario === "descarga") {
      await page.locator(".vita-speech-text").click();
      await expect(page.getByRole("dialog").first()).toBeVisible();
      await shot(page, "vita-abierta");
      await page.keyboard.press("Escape");
    }
    if (scenario === "fuerza") {
      await scrollTo(page, ".ex-items");
      const toggle = page.locator(".ex-item").first().getByRole("button", { name: "Cómo se hace" });
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator(".ex-item .ex-tech")).toHaveCount(1);
      await expect(page.locator(".ex-item").first().getByText("2 series × 8 reps")).toBeVisible();
      await shot(page, "fuerza-tecnica");
    }
    if (scenario === "pendiente") {
      await page.clock.install();
      // Demo por código: mob, bike, walk y str con sus dos cuadros.
      await expect(page.locator(".ex-item .ex-demo:not(.is-fallback)")).toHaveCount(4);
      await expect(page.locator(".ex-item .ex-demo-b").first()).toHaveCSS("display", REDUCED ? "none" : "block");
      // Sesión guiada completa: el paso Ejercicio se cumple al terminar.
      await scrollTo(page, ".ex-hero");
      await page.getByRole("button", { name: "Empezar sesión guiada" }).click();
      await expect(page.getByText("Ejercicio 1 de 4")).toBeVisible();
      await expect(page.locator(".ex-session-next")).toContainText("Siguiente: Bicicleta estática");
      await expect(page.getByRole("button", { name: /SOS/ }).first()).toBeVisible();
      await shot(page, "sesion");
      await page.getByRole("button", { name: "Pausar" }).click();
      await expect(page.locator(".ex-countdown span")).toHaveText("En pausa");
      await shot(page, "sesion-pausa");
      await page.getByRole("button", { name: "Continuar" }).click();
      for (const minutes of [3, 5, 5]) {
        await page.clock.fastForward(minutes * 60_000);
        await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
      }
      await page.clock.fastForward(120_000);
      await expect(page.getByText("Último ejercicio de hoy")).toBeVisible();
      await page.getByRole("button", { name: "Terminar sesión" }).click();
      await expect(page.getByRole("heading", { name: "¡Sesión hecha!" })).toBeVisible();
      await expect(page.getByText("Paso Ejercicio completado · +10 puntos")).toBeVisible();
      await shot(page, "celebracion");
      await page.getByRole("button", { name: "Volver al protocolo" }).click();
      await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
      return;
    }
    if (scenario === "recuperacion") {
      // «¿Algo te molesta hoy?»: opcional, ajusta al momento y lo explica.
      await scrollTo(page, ".ex-hero");
      await page.getByRole("button", { name: "¿Algo te molesta hoy?" }).click();
      const sheet = page.locator("ion-modal.ex-check-sheet");
      await expect(sheet.getByRole("heading", { name: "¿Algo te molesta hoy?" })).toBeVisible();
      await expect(sheet.locator(".ex-check-effect")).toHaveText("Si nada te molesta, tu sesión sigue igual.");
      await sheet.locator("ion-toggle").first().click();
      await expect(sheet.locator(".ex-check-effect")).toContainText("Bajamos un poco la carga");
      await page.waitForTimeout(400);
      await shot(page, "chequeo");
      await sheet.locator("ion-range").locator(".range-knob-handle").focus();
      for (let step = 0; step < 8; step++) await page.keyboard.press("ArrowRight");
      await expect(sheet.locator(".ex-check-label strong")).toHaveText("8 de 10 · fuerte");
      await expect(sheet.locator(".ex-check-effect")).toContainText("Descansa dos días");
      await shot(page, "chequeo-dolor");
      await sheet.getByRole("button", { name: "Listo" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Hoy descansas" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Empezar sesión guiada" })).toHaveCount(0);
      await expect(page.locator(".ex-check-chip")).toContainText("Dolor 8 de 10 · poca energía");
      await shot(page, "chequeo-pausa");
    }
    if (scenario === "en-curso") {
      await page.getByRole("button", { name: "Retomar · ejercicio 2 de 4" }).click();
      await expect(page.getByText("Ejercicio 2 de 4")).toBeVisible();
      await expect(page.locator(".ex-countdown strong")).toHaveText("3:20");
      await shot(page, "sesion-retomada");
    }
  });
}
