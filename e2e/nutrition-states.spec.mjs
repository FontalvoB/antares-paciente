// Capturas de Nutrición en cada estado del UX_MAP (fixture local, sin datos
// reales). Misma convención de nombres que protocol-states.spec.mjs:
//   nutrition-<escenario>[-<vista>][-<tag>]-<large|small>-<light|dark>[-text200].png
// IOSUI_SCENARIOS limita los escenarios (coma); por defecto, todos.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";
import { installNutritionScenario, isoInBogota, NUTRITION_SCENARIOS } from "./fixtures/nutrition-states.mjs";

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
  await page.screenshot({ path: `${SHOTS}/nutrition-${name}${TAG}-${size}-${scheme}${TEXT200 ? "-text200" : ""}.png` });
}

async function scrollTo(page, selector) {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
}

async function captureMealLogs(page) {
  const logs = [];
  await page.route("**/api/v1/program/nutrition/log", route => {
    const body = route.request().postDataJSON();
    logs.push(body);
    return route.fulfill({ json: { mealCode: body.mealCode, localDate: body.localDate, isDone: true } });
  });
  return logs;
}

async function open(page, baseURL, scenario, { supplements = false } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: IOS_INSETS });
  await installFixture(page.context(), baseURL, "es", { timeZoneId: "America/Bogota", localDate: isoInBogota(0), supplements });
  await installNutritionScenario(page, scenario);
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
  await expect(page.locator(".hm2-dock")).toBeVisible({ timeout: 20_000 });
  await page.locator(".hm2-dock").getByRole("button", { name: "Nutrición" }).click();
  await expect(page.getByRole("heading", { name: "Nutrición", level: 1 })).toBeVisible();
  await page.waitForTimeout(scenario === "lento" ? 300 : 1200);
  const bubble = page.getByRole("button", { name: "Descartar aviso de Vita" });
  if (await bubble.isVisible().catch(() => false)) await bubble.click();
}

for (const scenario of NUTRITION_SCENARIOS.filter((name) => !ONLY || ONLY.includes(name))) {
  test(`nutrición · ${scenario}`, async ({ page, baseURL }) => {
    await open(page, baseURL, scenario);
    if (scenario === "sin-conexion") {
      await page.context().setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    }
    await shot(page, scenario);
    if (scenario === "sin-plan" || scenario === "error") {
      // N8: sin menú, la tarjeta de estado explica y no queda «Comidas de hoy» vacío.
      await expect(page.locator(".wl-diet-state")).toBeVisible();
      await expect(page.locator(".wl-diet-meals")).toHaveCount(0);
    } else {
      await scrollTo(page, ".wl-diet-meals");
    }
    await shot(page, `${scenario}-dia`);
    // P0 200 %: el nombre de cada comida conserva ancho (no se apila letra por letra).
    for (const title of await page.locator(".wl-diet-meal-title").all()) {
      const width = await title.evaluate((el) => el.getBoundingClientRect().width);
      expect(width).toBeGreaterThan(90);
    }
    // N11: «Cambiar plato» con tarjetas ricas, selección visible y CTA fijo.
    const swap = page.locator(".wl-diet-now").getByRole("button", { name: /Cambiar plato/ });
    if (await swap.isVisible().catch(() => false)) {
      await swap.scrollIntoViewIfNeeded();
      await swap.click();
      const card = page.locator(".wl-diet-alternative").first();
      await expect(card).toBeVisible();
      await card.click();
      await expect(card).toHaveAttribute("aria-checked", "true");
      await expect(page.getByRole("button", { name: "Cambiar a este plato" })).toBeEnabled();
      await page.waitForTimeout(400);
      await shot(page, `${scenario}-cambiar`);
      await page.getByRole("button", { name: "Mantener el actual" }).click();
    }
    if (scenario === "parcial" || scenario === "vacio") {
      // N12: un vaso vacío suma 250 ml y queda lleno; las fichas rápidas son secundarias.
      await scrollTo(page, ".wl-diet-water");
      const before = await page.locator(".wl-diet-glass.is-filled").count();
      await page.locator(".wl-diet-glass:not(.is-filled)").first().click();
      await expect(page.locator(".wl-diet-glass.is-filled")).toHaveCount(before + 1);
      await expect(page.locator(".wl-diet-quick-action.is-primary")).toHaveCount(0);
      await page.waitForTimeout(350);
      await shot(page, `${scenario}-agua`);
    }
    if (scenario === "parcial") {
      // La tarjeta «Ahora» lleva la acción y el shell presenta la sugerencia.
      await expect(page.locator(".wl-diet-now").getByRole("button", { name: /Lo comí/ })).toBeVisible();
      await expect(page.locator(".wl-diet-why,.wl-diet-vita")).toHaveCount(0);
      // N13: aviso legal en una línea pequeña con ícono; nunca la línea suelta de «pendiente».
      await scrollTo(page, ".wl-diet-notice");
      await expect(page.locator(".wl-diet-notice ion-icon")).toHaveCount(1);
      await expect(page.locator(".wl-diet-notice")).not.toContainText("pendiente de revisión");
      await shot(page, "parcial-pie");
      // N11: la fila se despliega con alimentos (ícono 3D + porción) y solo una a la vez.
      const dinner = page.locator("#wl-meal-card-dinner .wl-diet-meal-toggle");
      const breakfast = page.locator("#wl-meal-card-breakfast .wl-diet-meal-toggle");
      await dinner.scrollIntoViewIfNeeded();
      await dinner.click();
      await expect(dinner).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("#wl-meal-card-dinner .wl-diet-food-icon").first()).toBeVisible();
      await page.waitForTimeout(400);
      await shot(page, "parcial-comida");
      await breakfast.click();
      await expect(dinner).toHaveAttribute("aria-expanded", "false");
      await expect(breakfast).toHaveAttribute("aria-expanded", "true");
    }
    if (scenario === "foto" || scenario === "foto-fallida" || scenario === "sin-conexion") {
      // N17: foto de punta a punta desde la galería (acción rápida «Foto»).
      await scrollTo(page, ".wl-diet-header");
      const photoAction = page.locator(".wl-diet-quick-action").filter({ hasText: "Foto" }).first();
      const modal = page.locator("ion-modal.wl-diet-modal");
      if (scenario === "sin-conexion") {
        // Sin red la foto se desactiva y explica por qué; el registro manual sigue disponible.
        await expect(photoAction).toBeDisabled();
        await expect(page.locator("#wl-diet-offline")).toBeVisible();
        await photoAction.scrollIntoViewIfNeeded();
        await shot(page, "sin-conexion-foto");
        await page.locator(".wl-diet-quick-action").filter({ hasText: "Manual" }).first().click();
        await expect(modal).toBeVisible();
        await expect(modal.getByLabel("Buscar alimento")).toBeVisible();
      } else {
        await photoAction.click();
        await expect(modal).toBeVisible();
        await page.locator(".nut-cam-error, .nut-cam-idle, .nut-cam").first().waitFor({ timeout: 10_000 }).catch(() => {});
        await shot(page, `${scenario}-captura`);
        await modal.locator("input[data-gallery-input]").setInputFiles("src/assets/nutrition/daily-breakfast.jpg");
        await expect(modal.getByText("Revisa tu foto")).toBeVisible();
        await shot(page, `${scenario}-vista-previa`);
        await modal.getByRole("button", { name: "Usar foto y analizar" }).click();
        const disclosure = page.getByRole("button", { name: "Aceptar y continuar", exact: true });
        const next = scenario === "foto" ? modal.getByRole("list", { name: "Alimentos detectados" }) : modal.getByRole("alert");
        await expect(disclosure.or(next)).toBeVisible({ timeout: 20_000 });
        if (await disclosure.isVisible()) {
          await page.getByRole("checkbox", { name: /doy mi permiso para usar la IA/ }).click();
          await disclosure.click();
        }
        await expect(next).toBeVisible({ timeout: 20_000 });
        if (scenario === "foto") {
          // Resultado editable con el ícono 3D de cada alimento (pollo, arroz).
          await expect(next.locator("img.wl-diet-item-icon")).toHaveCount(2);
          const before = await modal.locator(".wl-stepper output").first().textContent();
          await modal.getByRole("button", { name: /^Más / }).first().click();
          await expect(modal.locator(".wl-stepper output").first()).not.toHaveText(before ?? "");
          await shot(page, "foto-resultado");
        } else {
          // Error del análisis: explica, deja el registro manual y permite repetir la foto.
          await expect(next).toContainText("Busca o escribe lo que comiste");
          await expect(modal.getByLabel("Buscar alimento")).toBeVisible();
          await shot(page, "foto-fallida-error");
          await modal.getByRole("button", { name: "Repetir foto" }).click();
          await expect(modal.locator("input[data-gallery-input]")).toHaveCount(1);
        }
      }
      // Cancelar no registra nada.
      await modal.getByRole("button", { name: "Cerrar" }).first().click();
      await expect(modal).toBeHidden();
      // Los tres escenarios parten del desayuno registrado: cancelar lo conserva.
      await expect(page.getByText("1 de 4 comidas registradas")).toBeVisible();
      if (scenario === "foto") {
        const requests = await captureMealLogs(page);
        await photoAction.click();
        await modal.getByRole("button", { name: "Confirmar registro" }).click();
        await expect.poll(() => requests.length).toBe(1);
        expect(requests[0].intake).toMatchObject({
          source: "ai_photo", foodAnalysisId: "qa-analysis",
          items: [
            { name: "Pechuga de pollo", portion: expect.not.stringMatching(/^150 g$/) },
            { name: "Arroz blanco", portion: "200 g" },
          ],
        });
        await expect(page.getByText("2 de 4 comidas registradas")).toBeVisible();
      }
    }
    if (scenario === "parcial" && process.env.IOSUI_TABS) {
      // N7: pestañas secundarias con el mismo lenguaje visual.
      await scrollTo(page, ".wl-diet-header");
      await page.locator("#wl-diet-tab-plan").click();
      await page.waitForTimeout(600);
      await shot(page, "parcial-plan");
      await scrollTo(page, ".nutrition-plan-meals, .wl-diet-plan-meals");
      await shot(page, "parcial-plan-comidas");
      // N16: la comida abierta del plan del equipo lleva íconos de alimentos.
      const planMeal = page.locator("ion-accordion.nutrition-plan-meal").first();
      if (!(await planMeal.evaluate((el) => el.classList.contains("accordion-expanded")))) {
        await planMeal.locator("ion-item").click();
      }
      await expect(planMeal.locator(".premium-ingredient-icon").first()).toBeVisible();
      await planMeal.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await shot(page, "parcial-plan-abierta");
      await scrollTo(page, ".wl-diet-header");
      await page.locator("#wl-diet-tab-historial").click();
      await page.waitForTimeout(600);
      await shot(page, "parcial-historial");
      const cells = page.locator(".wl-diet-cell");
      await expect(cells).toHaveCount(35);
      const clipped = await cells.evaluateAll(days => days.filter(day => {
        const { width, height } = day.getBoundingClientRect();
        const number = day.querySelector("span");
        return width < 44 || height < 44 || number.scrollWidth > number.clientWidth;
      }).map(day => day.textContent));
      expect(clipped).toEqual([]);
    }
    if (scenario === "completo") {
      // REVIEW 1ab05177: sin comida pendiente, Foto y Manual se desactivan (se corrige en Historial).
      await scrollTo(page, ".wl-diet-header");
      for (const label of ["Foto", "Manual"]) {
        await expect(page.locator(".wl-diet-quick-action").filter({ hasText: label }).first()).toBeDisabled();
      }
    }
    if (scenario === "vencido") {
      await scrollTo(page, ".wl-diet-header");
      // N5: plan vencido sin botón de renovar; el encabezado no dice «Día 30».
      await expect(page.locator(".wl-diet-ended")).toContainText("Plan de 30 días terminado");
      await expect(page.locator(".wl-diet-ended").getByRole("button")).toHaveCount(0);
      await page.locator("#wl-diet-tab-plan").click();
      await expect(page.locator(".wl-diet-subtitle")).not.toContainText("Día 30");
      await shot(page, "vencido-plan");
    }
  });
}

// N18: registro manual de punta a punta. Valida, busca un alimento con su ícono,
// confirma y comprueba Hoy, Historial, Inicio y Protocolo (paso Dieta) y la persistencia.
if (!ONLY || ONLY.includes("manual")) {
  test("nutrición · manual de punta a punta", async ({ page, baseURL }) => {
    const logs = await captureMealLogs(page);
    await open(page, baseURL, "vacio");
    await expect(page.getByText("0 de 4 comidas registradas")).toBeVisible();
    await page.locator(".wl-diet-quick-action").filter({ hasText: "Manual" }).first().click();
    const modal = page.locator("ion-modal.wl-diet-modal");
    await expect(modal).toBeVisible();
    const title = (await modal.locator("#wl-diet-capture-title").textContent()) ?? "";
    const meal = title.split("·").pop()?.trim() ?? "";
    expect(meal).not.toBe("");
    if (TEXT200) {
      const overflow = await modal.evaluate(el => {
        const title = el.querySelector("#wl-diet-capture-title");
        const buttons = [...el.querySelectorAll(".wl-diet-dialog-actions ion-button")]
          .map(button => button.shadowRoot.querySelector(".button-native"));
        return [title, ...buttons].filter(node => node.scrollHeight > node.clientHeight + 1 ||
          node.scrollWidth > node.clientWidth + 1).map(node => node.textContent);
      });
      expect(overflow).toEqual([]);
    }

    // Sin alimentos, la hoja explica cómo empezar y no muestra números vacíos.
    await modal.getByRole("button", { name: "Confirmar registro" }).click();
    await expect(modal.locator(".meal-help[role=alert]")).toBeVisible();
    await expect(page.getByText("0 de 4 comidas registradas")).toBeAttached();

    // Buscar «arroz»: el resultado y el alimento añadido llevan su ícono 3D.
    await modal.getByLabel("Buscar alimento").locator("input").fill("arroz");
    const result = modal.getByRole("list", { name: "Resultados" }).locator("ion-button.wl-diet-search-result").first();
    await expect(result.locator("img.wl-diet-result-icon")).toBeVisible();
    await shot(page, "manual-busqueda");
    await result.click();
    const added = modal.getByRole("list", { name: "Alimentos añadidos" });
    await expect(added.locator("img.wl-diet-item-icon")).toHaveCount(1);
    await shot(page, "manual-alimento");
    await modal.getByRole("button", { name: "Confirmar registro" }).click();
    await expect(modal).toBeHidden();

    await expect.poll(() => logs.length).toBe(1);
    expect(logs[0].intake).toMatchObject({
      source: "manual", items: [{ name: expect.stringMatching(/Arroz/), portion: "100 g", calories: 130 }],
    });

    // Hoy: 1 de 4 y la comida marcada como registrada.
    await expect(page.getByText("1 de 4 comidas registradas")).toBeVisible();
    await scrollTo(page, ".wl-diet-meals");
    await shot(page, "manual-hoy");

    // Historial: aparece el registro de esa comida.
    await scrollTo(page, ".wl-diet-header");
    await page.locator("#wl-diet-tab-historial").click();
    await expect(page.locator(".wl-diet-history, .wl-diet-body").getByText(meal, { exact: false }).first()).toBeVisible();
    const food = page.locator(".wl-diet-entry-body").filter({hasText:/Arroz/}).first();
    await expect(food).toContainText("100 g");
    await food.scrollIntoViewIfNeeded();
    await shot(page, "manual-historial");

    // Inicio y Protocolo: el paso Dieta queda hecho (lo confirma el backend del fixture).
    await page.locator(".hm2-dock").getByRole("button", { name: "Inicio" }).click();
    await expect(page.locator(".hm2-dock")).toBeVisible();
    await expect(page.getByText(/^1\/5$/).first()).toBeAttached({ timeout: 15_000 });
    await page.getByRole("button", { name: "Ver todo" }).first().click();
    const protocol = page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ });
    await protocol.click();
    await expect(page.getByText(/1 de 5 pasos/)).toBeVisible({ timeout: 15_000 });
    await shot(page, "manual-protocolo");

    // Persistencia: salir y volver a entrar a Nutrición conserva el registro.
    // (Sin recargar: el escenario reescribe localStorage en cada carga.)
    await page.locator(".hm2-dock, .patient-footer").getByRole("button", { name: "Nutrición" }).first().click();
    await page.locator("#wl-diet-tab-hoy").click();
    await expect(page.getByText("1 de 4 comidas registradas")).toBeVisible();
  });
}

// N19: agua (sumar, deshacer, otra cantidad) y suplementos del día (tomar) con su efecto y persistencia.
if (!ONLY || ONLY.includes("agua-suplementos")) {
  test("nutrición · agua y suplementos", async ({ page, baseURL }) => {
    await open(page, baseURL, "vacio", { supplements: true });
    const water = page.locator("#wl-diet-water-title").locator("xpath=ancestor::section[1]");
    await water.scrollIntoViewIfNeeded();
    await expect(water).toContainText("0 de");
    // Un vaso suma 250 ml; el aviso permite deshacerlo.
    await water.getByRole("button", { name: "Vaso 1: añadir 250 ml" }).click();
    await expect(water.getByRole("button", { name: "Vaso 1: tomado" })).toBeVisible();
    const toast = page.locator("ion-toast").filter({ hasText: "Sumaste 250 ml de agua." });
    await expect(toast).toBeVisible();
    await shot(page, "agua-deshacer");
    await toast.locator("button", { hasText: "Deshacer" }).click({ force: true }).catch(async () => {
      await toast.evaluate((el) => el.shadowRoot?.querySelector("button")?.click());
    });
    await expect(water.getByRole("button", { name: "Vaso 1: añadir 250 ml" })).toBeVisible();
    // Otra cantidad: 500 ml = 2 vasos.
    await water.getByRole("button", { name: "Otra cantidad" }).click();
    await page.locator("ion-action-sheet").getByRole("button", { name: "500 ml" }).click();
    await expect(water.getByRole("button", { name: "Vaso 2: tomado" })).toBeVisible();
    await expect(water.getByRole("button", { name: "Vaso 3: añadir 250 ml" })).toBeVisible();

    // Suplementos: desde Inicio («Para ahora») se toma la dosis pendiente.
    await page.locator(".hm2-dock").getByRole("button", { name: "Inicio" }).click();
    const tile = page.locator('[data-quick="supplements"]');
    await expect(tile).toContainText("3 tomas hoy");
    await tile.click();
    const screen = page.locator('[data-patient-screen="wellness-supplements"]');
    await expect(screen.getByRole("heading", { name: "Suplementos", exact: true })).toBeVisible();
    const take = screen.getByRole("button", { name: /^Tomar / }).first();
    await expect(take).toBeVisible();
    const name = ((await take.getAttribute("aria-label")) ?? "").replace(/^Tomar /, "");
    await take.click();
    await expect(screen.locator(".sp-dose.is-taken").filter({ hasText: name })).toBeVisible();
    await shot(page, "suplemento-tomado");

    // Persistencia: volver a Nutrición conserva el agua; volver a Suplementos, la toma.
    await page.locator(".hm2-dock, .patient-footer").getByRole("button", { name: "Nutrición" }).first().click();
    await page.locator("#wl-diet-tab-hoy").click();
    await expect(page.getByRole("button", { name: "Vaso 2: tomado" })).toBeVisible();
    await page.locator(".hm2-dock, .patient-footer").getByRole("button", { name: "Inicio" }).first().click();
    await page.locator('[data-quick="supplements"]').click();
    await expect(page.locator('[data-patient-screen="wellness-supplements"] .sp-dose.is-taken').filter({ hasText: name })).toBeVisible();
  });
}
