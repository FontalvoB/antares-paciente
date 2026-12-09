// AWA-199 · Pulido iOS de Nutrición y Cerrar el día (defectos del build 393).
// Reproduce en viewports de iPhone (390×844 y 375×812, Chromium y WebKit) y
// comprueba invariantes geométricos: sin franjas por doble safe area, sin
// solapes del pie, sin desbordes horizontales, CTA iris y campos con caja.
// En Chromium se emulan los insets reales de iOS (env(safe-area-inset-*)).
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { copy, installFixture } from "./fixtures/kan173.mjs";

const lang = "en";
const t = copy(lang);
const PHASE = process.env.AWA199_PHASE ?? "after";
const SHOTS = process.env.AWA199_SHOTS;
const IOS_INSETS = { top: 47, bottom: 34, left: 0, right: 0 };

test.use({
  locale: "en-US",
  timezoneId: "Europe/Madrid",
  contextOptions: { reducedMotion: "reduce" },
  actionTimeout: 8_000,
});

async function shot(page, name) {
  if (!SHOTS) return;
  const dir = `${SHOTS}/${PHASE}`;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({
    path: `${dir}/${test.info().project.name}-${name}.png`,
  });
}

async function setUp(page, baseURL) {
  if (test.info().project.use.browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {
      insets: IOS_INSETS,
    });
  }
  await page.clock.setFixedTime(
    new Date(Date.parse("2026-11-29T23:00:00Z") - 60_000),
  );
  const fixture = await installFixture(page.context(), baseURL, lang, {
    timeZoneId: "Europe/Madrid",
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  return fixture;
}

const button = (scope, label) =>
  scope.getByRole("button", { name: t(label), exact: true });

async function openNutrition(page) {
  await button(page, "Continuar mi plan").click();
  await page
    .locator(".wp-card")
    .filter({ has: page.getByRole("heading", { name: t("Dieta") }) })
    .getByRole("button", { name: t("Abrir módulo"), exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: t("Nutrición"), exact: true }),
  ).toBeVisible();
}

async function openCloseDay(page) {
  await button(page, "Más opciones").click();
  await button(page, "Cerrar el día").click();
  const consent = page.getByRole("checkbox", {
    name: t("Acepto el uso de mis datos sensibles para mi plan de bienestar."),
    exact: true,
  });
  const form = page.getByRole("form", { name: t("Registro de hoy") });
  await expect(form.or(consent)).toBeVisible();
  if (await consent.isVisible()) {
    await consent.click();
    await button(page, "Continuar").click();
  }
  await expect(
    page.getByRole("form", { name: t("Registro de hoy") }),
  ).toBeVisible();
}

/** Elementos visibles cuyo borde derecho sale de su contenedor de referencia. */
function overflowing(page, root) {
  return page
    .locator(root)
    .first()
    .evaluate((box) => {
      const limit = box.getBoundingClientRect().right + 0.5;
      return [...box.querySelectorAll("*")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.right > limit;
        })
        .map((el) =>
          `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 80),
        );
    });
}

test("AWA199-01 Nutrición: cabecera sin franja muerta y subtítulo legible", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openNutrition(page);
  await shot(page, "nutrition-today");
  const gap = await page.evaluate(() => {
    const bar = document
      .querySelector(".patient-toolbar")
      ?.getBoundingClientRect();
    const title = document
      .querySelector(".wl-diet-title")
      ?.getBoundingClientRect();
    return bar && title ? title.top - bar.bottom : null;
  });
  expect(gap).not.toBeNull();
  expect(gap).toBeLessThanOrEqual(28);
  const subtitle = page.locator(".wl-diet-subtitle");
  const notice = page.locator(".wl-diet-notice");
  const [s, n] = [await subtitle.boundingBox(), await notice.boundingBox()];
  expect(s.y + s.height).toBeLessThanOrEqual(n.y);
  expect(
    await subtitle.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(14);

  await page.locator('ion-segment-button[value="plan"]').click();
  await page.waitForTimeout(400);
  await shot(page, "nutrition-plan");
  expect(await overflowing(page, ".wl-diet-body")).toEqual([]);

  await page.locator('ion-segment-button[value="historial"]').click();
  await page.waitForTimeout(400);
  await shot(page, "nutrition-history");
  expect(await overflowing(page, ".wl-diet-body")).toEqual([]);
});

test("AWA199-02 Registro manual: hoja con cabecera segura y campos con caja", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openNutrition(page);
  await page
    .getByRole("group", { name: t("Registrar rápido") })
    .getByText(t("Manual"), { exact: true })
    .click();
  const dialog = page.locator("ion-modal.wl-diet-modal .wl-diet-dialog");
  await expect(dialog.locator("h2")).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, "manual-log");
  const [close, title] = [
    await dialog.locator(".wl-diet-close").boundingBox(),
    await dialog.locator("h2").boundingBox(),
  ];
  // Carriles separados: el título termina antes de que empiece la X.
  expect(title.x + title.width).toBeLessThanOrEqual(close.x);
  expect(
    await overflowing(page, "ion-modal.wl-diet-modal .wl-diet-dialog"),
  ).toEqual([]);
  // Caja visible: el campo tiene borde en los cuatro lados, no solo subrayado.
  const field = dialog.locator(".wl-diet-fields ion-input").first();
  const border = await field.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.borderTopWidth, s.borderLeftWidth, s.borderRightWidth].map(
      parseFloat,
    );
  });
  expect(Math.min(...border)).toBeGreaterThan(0);
  await field.locator("input").focus();
  await shot(page, "manual-log-focus");
  const ring = await field.evaluate((el) => getComputedStyle(el).borderColor);
  expect(ring).not.toBe(
    await dialog
      .locator(".wl-diet-fields ion-input")
      .nth(1)
      .evaluate((el) => getComputedStyle(el).borderColor),
  );
});

test("AWA199-03 Revisar registro: resultado en una columna sin desbordes", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await page.route("**/api/v1/foodai/analyze**", (route) =>
    route.fulfill({
      json: {
        foods: [
          {
            name: "Fideos chinos con salsa de huevo",
            nameEn: "Chinese noodles with egg sauce",
            confidence: 0.85,
            portion: { estimatedGrams: 350 },
            nutritionStatus: "unavailable",
          },
          {
            name: "Pollo frito o rebozado",
            nameEn: "Fried or breaded chicken",
            confidence: 0.8,
            portion: { estimatedGrams: 150 },
            nutritionStatus: "unavailable",
          },
          {
            name: "Cereales o granola",
            nameEn: "Cereal or granola",
            confidence: 0.65,
            portion: { estimatedGrams: 80 },
            nutritionStatus: "unavailable",
          },
        ],
        summary: {
          calories: 1541,
          protein: 60.9,
          carbohydrates: 171.5,
          fat: 69.4,
          fiber: 9.3,
        },
      },
    }),
  );
  await openNutrition(page);
  await page
    .getByRole("group", { name: t("Registrar rápido") })
    .getByText(t("Foto"), { exact: true })
    .click();
  const modal = page.locator("ion-modal.wl-diet-modal");
  await modal.locator("input[data-gallery-input]").setInputFiles({
    name: "plato.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const analyze = button(modal, "Usar foto y analizar");
  await expect(analyze).toBeVisible();
  await analyze.click();
  // Aviso de IA (primer uso): se acepta para llegar al resultado.
  const result = modal.locator(".wl-diet-result").first();
  const permission = page.getByRole("checkbox", {
    name: t("Entiendo qué datos se envían y quién los recibe, y doy mi permiso para usar las funciones de IA."),
  });
  await expect(result.or(permission)).toBeVisible({ timeout: 15_000 });
  if (await permission.isVisible()) {
    await permission.click();
    await button(page, "Aceptar y continuar").click();
  }
  await expect(result).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(400);
  await shot(page, "review-entry");
  expect(await result.evaluate((el) => getComputedStyle(el).display)).toBe(
    "grid",
  );
  expect(
    await overflowing(page, "ion-modal.wl-diet-modal .wl-diet-dialog"),
  ).toEqual([]);
});

test("AWA199-04 Editar registro: hoja a la medida y CTA iris", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openNutrition(page);
  await page
    .getByRole("region", { name: t("Desayuno") })
    .getByRole("button", { name: t("Lo comí"), exact: true })
    .click();
  await page.locator('ion-segment-button[value="historial"]').click();
  await page.locator(".wl-diet-entry ion-button").first().click();
  const sheet = page.locator("ion-modal.wl-diet-sheet");
  await expect(sheet.locator("h2")).toBeVisible();
  await page.waitForTimeout(700);
  await shot(page, "edit-entry");
  const cta = sheet.locator(".wl-diet-dialog-actions ion-button:not([fill])");
  const iris = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--aw-iris")
      .trim(),
  );
  const ctaBg = await cta.evaluate(
    (el) =>
      getComputedStyle(el.shadowRoot.querySelector(".button-native"))
        .backgroundColor,
  );
  const probe = await page.evaluate((color) => {
    const el = document.createElement("i");
    el.style.color = color;
    document.body.append(el);
    const value = getComputedStyle(el).color;
    el.remove();
    return value;
  }, iris);
  expect(ctaBg).toBe(probe);
  const panel = await sheet.locator(".wl-diet-dialog").boundingBox();
  const viewport = page.viewportSize();
  expect(panel.height).toBeLessThan(viewport.height * 0.85);
});

test("AWA199-05 Cerrar el día: el pie nunca tapa el formulario", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openCloseDay(page);
  await page.waitForTimeout(400);
  await shot(page, "close-day-top");
  const scroller = page.locator(".wc-scroll");
  const footer = page.locator(".wc-footer");
  // En cualquier posición de scroll, el pie no se superpone al área desplazable.
  for (const position of [0, 300, 99_999]) {
    await scroller.evaluate((el, y) => el.scrollTo(0, y), position);
    await page.waitForTimeout(150);
    const [s, f] = [await scroller.boundingBox(), await footer.boundingBox()];
    expect(f.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
  }
  await shot(page, "close-day-bottom");
  // "Peso y cintura" y "Opcional" separados.
  const gap = await page.locator(".wc-measures").evaluate((el) => {
    const [label, value] = el.querySelectorAll("span");
    return (
      value.getBoundingClientRect().left - label.getBoundingClientRect().right
    );
  });
  expect(gap).toBeGreaterThanOrEqual(4);
});

test("AWA199-06 Día cerrado: resumen sin cortes de línea", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openCloseDay(page);
  const form = page.getByRole("form", { name: t("Registro de hoy") });
  await form
    .getByRole("radiogroup", { name: t("Energía"), exact: true })
    .getByRole("radio", { name: t("Energía {value} de 5", { value: 4 }) })
    .click();
  await form
    .getByRole("button", { name: t("Bajar dolor"), exact: true })
    .click();
  await form
    .getByRole("radiogroup", { name: t("¿Cuánto seguiste tu plan?") })
    .getByRole("radio", { name: t("Casi"), exact: true })
    .click();
  await form.getByRole("radio", { name: t("Sí"), exact: true }).click();
  const sleep = form.getByRole("slider", { name: t("Sueño"), exact: true });
  await sleep.evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    for (const value of ["6.5", "7.5"]) {
      setter.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await shot(page, "close-day-filled");
  await page.locator(".wc-submit").click();
  await expect(
    page.getByRole("heading", { name: t("Día cerrado"), exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, "day-closed");
  const lines = await page
    .locator(".wc-summary dd")
    .evaluateAll((items) =>
      items.map((dd) =>
        Math.round(
          dd.getBoundingClientRect().height /
            (parseFloat(getComputedStyle(dd).lineHeight) ||
              parseFloat(getComputedStyle(dd).fontSize) * 1.35),
        ),
      ),
    );
  for (const count of lines) expect(count).toBeLessThanOrEqual(1);
});
