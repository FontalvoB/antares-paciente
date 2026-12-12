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
  const bubble = page.getByRole("button", { name: "Descartar aviso de Vita" });
  if (await bubble.isVisible().catch(() => false)) await bubble.click();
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
    for (const [selector, name] of [[".ex-week", "semana"], [".ex-list", "ejercicios"], [".ex-roadmap", "progreso"], [".ex-vita", "vita"]]) {
      if (await page.locator(selector).count()) {
        await scrollTo(page, selector);
        await shot(page, `${scenario}-${name}`);
      }
    }
    if (scenario === "fuerza") {
      await scrollTo(page, ".ex-list");
      const toggle = page.locator(".ex-item").first().getByRole("button", { name: "Cómo se hace" });
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator(".ex-item .ex-tech")).toHaveCount(1);
      await expect(page.locator(".ex-item").first().getByText("2 series × 8 reps")).toBeVisible();
      await shot(page, "fuerza-tecnica");
    }
    if (scenario === "pendiente") {
      // Demo por código: mob, bike, walk y str con sus dos cuadros.
      await expect(page.locator(".ex-item .ex-demo:not(.is-fallback)")).toHaveCount(4);
      await expect(page.locator(".ex-item .ex-demo-b").first()).toHaveCSS("display", REDUCED ? "none" : "block");
    }
  });
}
