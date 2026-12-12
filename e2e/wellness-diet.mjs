/**
 * QA manual · Nutrición (rediseño N1–N16). Chromium con la API sintética de
 * e2e/fixtures (kan173 + nutrition-states «vacio»), a 390 y 320 px.
 *
 * Recorre: Inicio → Nutrición desde la barra → Hoy (resumen, «Ahora», cambiar
 * plato si el menú trae alternativas, agua, «Lo comí», comida desplegable, foto con IA y confirmación) →
 * Plan del equipo con íconos de alimentos → Historial → volver a Inicio y
 * reabrir con el registro conservado. Ver la base y el servidor en
 * e2e/fixtures/manual-qa.mjs.
 */
import { installFixture } from "./fixtures/kan173.mjs";
import { installNutritionScenario, isoInBogota } from "./fixtures/nutrition-states.mjs";
import { dismissVita, dock, expect, origin, runWidths } from "./fixtures/manual-qa.mjs";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2kAAAAASUVORK5CYII=",
  "base64",
);

await runWidths("wellness-diet", async ({ page, context, shot }) => {
  // 07:30 en Bogotá: la comida de «Ahora» es el desayuno.
  await page.clock.setFixedTime(new Date(`${isoInBogota(0)}T07:30:00-05:00`));
  await installFixture(context, origin, "es", { timeZoneId: "America/Bogota" });
  await installNutritionScenario(page, "vacio");

  await page.goto(origin);
  await expect(dock(page)).toBeVisible({ timeout: 60_000 });
  await dock(page).getByRole("button", { name: "Nutrición", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nutrición", level: 1 })).toBeVisible();
  await page.waitForTimeout(1200);
  await dismissVita(page);
  const progress = (count) => page.getByText(`${count} de 4 comidas registradas`, { exact: true });
  await expect(progress(0)).toBeVisible();
  await shot("01-hoy");

  // «Ahora»: el desayuno con sus alimentos, kcal y proteína; «Lo comí» es la acción principal.
  const now = page.locator(".wl-diet-now");
  await expect(now).toContainText("Desayuno");
  await expect(now).toContainText("Arepa de maíz");
  await expect(now.getByRole("button", { name: /Lo comí/ })).toBeVisible();
  await expect(now.getByRole("button", { name: /Foto con IA/ })).toBeVisible();
  // «Cambiar plato» solo aparece si el catálogo tiene alternativas para esa comida
  // (el menú sintético no las trae; con la cuenta real se revisa en el simulador).
  const swap = now.getByRole("button", { name: /Cambiar plato/ });
  if (await swap.isVisible().catch(() => false)) {
    await swap.click();
    const alternative = page.locator(".wl-diet-alternative:not([aria-checked='true'])").first();
    await alternative.click();
    await expect(alternative).toHaveAttribute("aria-checked", "true");
    await shot("02-cambiar-plato");
    await page.getByRole("button", { name: "Mantener el actual" }).click();
    await expect(alternative).toBeHidden();
  }

  // Agua: cada vaso suma 250 ml y queda lleno.
  const filled = page.locator(".wl-diet-glass.is-filled");
  const empty = page.locator(".wl-diet-glass:not(.is-filled)").first();
  await empty.scrollIntoViewIfNeeded();
  await expect(filled).toHaveCount(0);
  await empty.click();
  await expect(filled).toHaveCount(1);
  await shot("03-agua");

  // «Lo comí» registra el desayuno con los macros del plan.
  await now.scrollIntoViewIfNeeded();
  await now.getByRole("button", { name: /Lo comí/ }).click();
  await expect(progress(1)).toBeVisible();

  // Línea del día: la fila se despliega con alimentos y solo una a la vez.
  const dinner = page.locator("#wl-meal-card-dinner .wl-diet-meal-toggle");
  const lunch = page.locator("#wl-meal-card-lunch .wl-diet-meal-toggle");
  await dinner.scrollIntoViewIfNeeded();
  await dinner.click();
  await expect(dinner).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#wl-meal-card-dinner .wl-diet-food-icon").first()).toBeVisible();
  await shot("04-comida-abierta");
  await lunch.click();
  await expect(dinner).toHaveAttribute("aria-expanded", "false");
  await expect(lunch).toHaveAttribute("aria-expanded", "true");

  // Foto con IA: galería → analizar → revisar y confirmar (nunca registra sin confirmar).
  await page.locator(".wl-diet-header").scrollIntoViewIfNeeded();
  await page.locator(".wl-diet-quick-action").filter({ hasText: "Foto" }).first().click();
  const modal = page.locator("ion-modal.wl-diet-modal");
  await expect(modal).toBeVisible();
  await modal.locator("input[data-gallery-input]").setInputFiles({ name: "plato.png", mimeType: "image/png", buffer: PNG });
  await modal.getByRole("button", { name: "Usar foto y analizar" }).click();
  // Primer uso de la IA: aviso de privacidad (qué se envía y a quién) con permiso explícito.
  const disclosure = page.getByRole("button", { name: "Aceptar y continuar", exact: true });
  await expect(disclosure.or(modal.getByRole("button", { name: "Confirmar registro" }))).toBeVisible();
  if (await disclosure.isVisible()) {
    await shot("05-aviso-ia");
    await page.getByRole("checkbox", { name: /doy mi permiso para usar la IA/ }).click();
    await disclosure.click();
  }
  const confirm = modal.getByRole("button", { name: "Confirmar registro" });
  await expect(confirm).toBeEnabled();
  await expect(progress(1)).toBeVisible();
  await shot("06-foto-revision");
  await confirm.click();
  await expect(modal).toBeHidden();
  await expect(progress(2)).toBeVisible();

  // Plan del equipo: comidas con ícono por alimento y porción.
  await page.locator(".wl-diet-header").scrollIntoViewIfNeeded();
  await page.locator("#wl-diet-tab-plan").click();
  const planMeal = page.locator("ion-accordion.nutrition-plan-meal").first();
  await expect(planMeal).toBeVisible();
  if (!(await planMeal.evaluate((el) => el.classList.contains("accordion-expanded")))) {
    await planMeal.locator("ion-item").click();
  }
  await expect(planMeal.locator(".premium-ingredient-icon").first()).toBeVisible();
  await planMeal.scrollIntoViewIfNeeded();
  await shot("07-plan");

  await page.locator(".wl-diet-header").scrollIntoViewIfNeeded();
  await page.locator("#wl-diet-tab-historial").click();
  await expect(page.locator("#wl-diet-tab-historial")).toHaveClass(/segment-button-checked/);
  // La foto confirmada queda como registro editable del día.
  await expect(page.getByText("610 kcal", { exact: true })).toBeVisible();
  await shot("08-historial");

  // Al volver, Nutrición recuerda la pestaña y el día conserva comidas y agua.
  await dock(page).getByRole("button", { name: "Inicio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible();
  await dock(page).getByRole("button", { name: "Nutrición", exact: true }).click();
  await expect(page.locator("#wl-diet-tab-historial")).toHaveClass(/segment-button-checked/);
  await page.locator("#wl-diet-tab-hoy").click();
  await expect(progress(2)).toBeVisible();
  await expect(filled).toHaveCount(1);
  return {};
});
