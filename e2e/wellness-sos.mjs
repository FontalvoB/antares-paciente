/**
 * QA manual · SOS global (KAN-137) en la app actual. Chromium con la API
 * sintética de e2e/fixtures (kan173 + nutrition-states), a 390 y 320 px.
 *
 * 1. Sesión guiada de Ejercicio: el SOS de la cabecera sigue visible y sin tapar.
 * 2. Un toque abre la cuenta regresiva accesible; cancelar no avisa a nadie.
 * 3. Con una hoja de Nutrición abierta, el acceso SOS queda debajo (no se superpone);
 *    al cerrarla, el SOS de la cabecera abre la cuenta regresiva.
 * 4. Sin cancelar, a los 5 s se llama a emergencias y se registra un aviso local.
 * El SOS local no llama al backend de SOS. Ver la base en e2e/fixtures/manual-qa.mjs.
 */
import assert from "node:assert/strict";
import { installFixture } from "./fixtures/kan173.mjs";
import { installNutritionScenario } from "./fixtures/nutrition-states.mjs";
import { dismissVita, dock, expect, origin, runWidths } from "./fixtures/manual-qa.mjs";

/** El centro del elemento recibe el toque: nada lo tapa. */
async function assertOnTop(page, locator, label) {
  const box = await locator.boundingBox();
  assert.ok(box, `${label}: sin caja`);
  const onTop = await locator.evaluate((element, point) => {
    const hit = document.elementFromPoint(point.x, point.y);
    // Ionic pasa el aria-label al <button> interno: se compara también con su host.
    const root = element.getRootNode();
    const target = root instanceof ShadowRoot ? root.host : element;
    if (hit && (target === hit || target.contains(hit) || target.shadowRoot?.contains(hit))) return true;
    return hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).slice(0, 80)}` : "nada";
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  assert.equal(onTop, true, `${label}: tapado por ${onTop}`);
}

const read = (page, key) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "[]"), key);
const audit = (page) => read(page, "wellness.sos.audit.v1");
const notices = (page) => read(page, "wellness.sos.notices.v1");

await runWidths("wellness-sos", async ({ page, context, shot }) => {
  const fixture = await installFixture(context, origin, "es", { timeZoneId: "America/Bogota" });
  await installNutritionScenario(page, "vacio");
  // Reloj controlable que avanza solo: se pausa para revisar la cuenta regresiva
  // sin que los 5 s se agoten en un equipo lento.
  await page.clock.install();
  // pauseAt exige un instante futuro: con margen amplio no falla aunque el equipo
  // tarde en responder (antes de abrir el SOS no hay cuenta regresiva que adelantar).
  const pause = () => page.evaluate(() => Date.now()).then((now) => page.clock.pauseAt(now + 30_000));
  await page.goto(origin);
  await expect(dock(page)).toBeVisible({ timeout: 60_000 });

  // 1) Sesión guiada: el SOS de la cabecera sigue visible y nada lo tapa.
  await dock(page).getByRole("button", { name: "Ejercicio", exact: true }).click();
  const gate = page.getByRole("heading", { name: "Datos sensibles" });
  await expect(gate.or(page.getByRole("button", { name: "Empezar sesión guiada" }))).toBeVisible();
  if (await gate.isVisible()) {
    await page.getByRole("checkbox", { name: /Acepto el uso de mis datos sensibles/ }).click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
  }
  await dismissVita(page);
  await page.getByRole("button", { name: "Empezar sesión guiada" }).click();
  await expect(page.getByRole("button", { name: "Terminar sesión" })).toBeVisible();
  const headerSos = page.getByRole("button", { name: "Abrir SOS de emergencia" }).first();
  await assertOnTop(page, headerSos, "SOS de la cabecera en la sesión");
  await shot("01-sesion");

  // 2) Cuenta regresiva accesible por encima de la sesión. Cancelar no avisa.
  await pause();
  await headerSos.click();
  const dialog = page.getByRole("dialog", { name: "Asistencia de emergencia SOS" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: /Se abrirá el marcador del 911 en/ })).toBeVisible();
  const cancel = dialog.getByRole("button", { name: "Cancelar SOS" }).first();
  await assertOnTop(page, cancel, "Cancelar en la cuenta regresiva");
  await shot("02-cuenta-regresiva");
  await cancel.click();
  await page.clock.resume();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Terminar sesión" })).toBeVisible();
  assert.deepEqual((await audit(page)).map((entry) => entry.result), ["cancelled"]);
  assert.deepEqual(await notices(page), []);

  // 3) Modal abierto (foto de Nutrición): el acceso SOS queda bajo la hoja de Ionic
  //    (88a18c0b, ios-shell) y no se superpone; al cerrar la hoja vuelve el de la cabecera.
  await dock(page).getByRole("button", { name: "Nutrición", exact: true }).click().catch(async () => {
    await page.getByRole("button", { name: "Salir de la sesión" }).click();
    await dock(page).getByRole("button", { name: "Nutrición", exact: true }).click();
  });
  await expect(page.getByRole("heading", { name: "Nutrición", level: 1 })).toBeVisible();
  await dismissVita(page);
  await page.locator(".wl-diet-now").getByRole("button", { name: /Foto con IA/ }).click();
  const sheet = page.locator("ion-modal.wl-diet-modal");
  await expect(sheet).toBeVisible();
  await expect(page.locator(".sos-quick-access")).toHaveCount(0);
  await shot("03-modal");
  await sheet.evaluate((el) => el.dismiss());
  await expect(sheet).toBeHidden();

  // 4) Sin cancelar: a los 5 s se llama a emergencias y queda un aviso local.
  const nutritionSos = page.getByRole("button", { name: "Abrir SOS de emergencia" }).first();
  await assertOnTop(page, nutritionSos, "SOS de la cabecera en Nutrición");
  await pause();
  await nutritionSos.click();
  await expect(dialog).toBeVisible();
  await assertOnTop(page, dialog.getByRole("button", { name: "Cancelar SOS" }).first(), "Cuenta regresiva en Nutrición");
  await page.clock.runFor(6_000);
  await page.clock.resume();
  await expect.poll(async () => (await audit(page)).map((entry) => entry.result), { timeout: 12_000 })
    .toEqual(["cancelled", "called_911"]);
  assert.equal((await notices(page)).length, 1);
  // Tras la llamada queda el panel SOS con el equipo y los contactos.
  await expect(page.getByText("Mi equipo", { exact: true })).toBeVisible();
  assert.equal(await page.evaluate(() => document.body.innerText.includes("en camino")), false);
  await shot("04-llamada");
  assert.deepEqual(fixture.writes.sos, [], "el SOS local no debe escribir en el backend de SOS");
  return { audit: (await audit(page)).map(({ result, screen }) => ({ result, screen })) };
});
