// AWA-242 · «Hey Vita»: indicador de escucha sobre Vita flotante.
// El simulador no puede mostrarlo sin conceder micrófono y reconocimiento de voz,
// así que aquí la app corre como iOS con el plugin VitaWake simulado: nunca se
// abre un micrófono real.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const SHOTS = process.env.AWA242_SHOTS;
const owner = "11111111-1111-4111-8111-111111111111";

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

async function fakeWake(page, { enabled }) {
  await page.addInitScript(({ owner, enabled }) => {
    if (enabled) localStorage.setItem(`vita.wake.${owner}`, "1");
    const calls = (window.__wake = { listen: 0, authorize: 0 });
    let listener = null;
    window.CapacitorCustomPlatform = { name: "ios" };
    const promise = name => ({ name, rtype: "promise" });
    const callback = name => ({ name, rtype: "callback" });
    window.Capacitor = {
      PluginHeaders: [{ name: "VitaWake", methods: [promise("authorize"), promise("listen"), promise("stop"),
        callback("addListener"), callback("removeListener")] }],
      nativePromise(_plugin, method) {
        if (method === "authorize") { calls.authorize++; return Promise.resolve(); }
        if (method === "listen") {
          calls.listen++;
          setTimeout(() => listener?.({}), 50);
          return new Promise(() => {});
        }
        return Promise.resolve();
      },
      nativeCallback(_plugin, method, options, cb) {
        if (method === "addListener" && options.eventName === "wakeListening") listener = cb;
        return Promise.resolve("1");
      },
    };
  }, { owner, enabled });
}

test.use({ locale: "es-CO", timezoneId: "America/Bogota", actionTimeout: 8_000 });

for (const reducedMotion of ["no-preference", "reduce"]) {
  test(`con «Hey Vita» encendido, Vita muestra el micrófono y VoiceOver lo anuncia (${reducedMotion})`, async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion });
    await fakeWake(page, { enabled: true });
    await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
    await page.goto("/");
    const orb = page.locator(".vita-landing .hm2-dock-vita");
    await expect(orb.locator(".vita-wake-badge")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Vita te escucha" })).toHaveText("Vita te escucha. Di «Hey Vita» para hablar.");
    await expect(orb).toHaveAttribute("aria-description", /Escuchando «Hey Vita»/);
    const halo = await orb.locator(".vita-wake-badge").evaluate(el => getComputedStyle(el, "::after").animationName);
    expect(halo).toBe(reducedMotion === "reduce" ? "none" : "vitaWakeHalo");
    // Sin solaparse con el texto de Vita ni salirse de la pantalla.
    const box = await orb.locator(".vita-wake-badge").boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await page.waitForTimeout(400);
    await shot(page, `inicio-escuchando-${reducedMotion}`);
  });
}

test("apagado por defecto: no escucha ni pide permisos al abrir la app", async ({ page, baseURL }) => {
  await fakeWake(page, { enabled: false });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota" });
  await page.goto("/");
  await expect(page.locator(".vita-landing .hm2-dock-vita")).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__wake)).toEqual({ listen: 0, authorize: 0 });
  await expect(page.locator(".vita-wake-badge")).toHaveCount(0);
});
