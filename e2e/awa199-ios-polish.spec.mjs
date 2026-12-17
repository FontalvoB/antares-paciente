// AWA-199 · Pulido iOS de Nutrición y Cerrar el día (defectos del build 393).
// Reproduce en viewports de iPhone (390×844 y 375×812, Chromium y WebKit) y
// comprueba invariantes geométricos: sin franjas por doble safe area, sin
// solapes del pie, sin desbordes horizontales, CTA iris y campos con caja.
// En Chromium se emulan los insets reales de iOS (env(safe-area-inset-*)).
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { copy, installFixture } from "./fixtures/kan173.mjs";

// AWA238_LANG=es saca las capturas en español; la suite corre en inglés.
const lang = process.env.AWA238_LANG ?? "en";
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

/**
 * Espera a que termine la entrada del panel de pestaña (framer-motion, WAAPI).
 * Con el reloj fijado la animación avanza lenta: capturar antes da un panel
 * semitransparente que no existe en el dispositivo.
 */
async function settled(page) {
  // El panel se vuelve a montar al cambiar de pestaña (key): se espera a que el
  // nuevo sea opaco, no solo a las animaciones del que hubiera en ese instante.
  const panel = page.locator(".wl-diet-panel");
  await expect
    .poll(() => panel.evaluate((el) => getComputedStyle(el).opacity), { timeout: 15_000 })
    .toBe("1");
  await panel.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );
}

/**
 * Al final del scroll, cada elemento indicado queda entero por encima del
 * compositor de Vita (y de su aviso), con un respiro mínimo.
 */
async function clearOfComposer(page, selector) {
  await page.locator(".wl-diet-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(250);
  return page.evaluate((sel) => {
    const footer = document.querySelector(".patient-footer");
    const top = footer ? footer.getBoundingClientRect().top : innerHeight;
    return [...document.querySelectorAll(sel)].map((el) =>
      Math.round(top - el.getBoundingClientRect().bottom),
    );
  }, selector);
}

const button = (scope, label) =>
  scope.getByRole("button", { name: t(label), exact: true });

/**
 * Inicio v2 (AWA-210/AWA-206) ya no muestra el plan ni el menú de cabecera: el
 * programa se abre desde la hoja «Ver todo» de Explora. La pantalla del plan
 * conserva su menú «Más opciones» (WellnessFrame).
 */
async function openProgram(page) {
  await page.locator("[data-quick-all]").click();
  await page
    .locator("ion-modal.hm2-explore-sheet")
    .getByRole("button", { name: new RegExp("^" + t("Programa")) })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: t("Tu Plan de Bienestar"), exact: true }),
  ).toBeVisible();
}

async function openNutrition(page) {
  await openProgram(page);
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

/** Desde Inicio pasa por el programa; desde una pantalla del plan usa su menú. */
async function openCloseDay(page, { fromHome = true } = {}) {
  if (fromHome) await openProgram(page);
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

/**
 * Auditoría de texto visible dentro de `root`: tamaño mínimo de 14 px y
 * contraste WCAG ≥ 4.5. El fondo se obtiene componiendo las capas
 * translúcidas hacia arriba (vidrio) y la tinta hereda la opacidad acumulada
 * de sus ancestros, que es lo que de verdad ve el usuario.
 */
function textAudit(page, root) {
  return page.evaluate((selector) => {
    const parse = (value) => {
      const m = value.match(/rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:[,/] ?([\d.]+))?\)/);
      return m
        ? { rgb: [+m[1], +m[2], +m[3]], a: m[4] === undefined ? 1 : +m[4] }
        : { rgb: [0, 0, 0], a: 0 };
    };
    const blend = (top, base) =>
      top.rgb.map((v, i) => Math.round(top.a * v + (1 - top.a) * base[i]));
    const luminance = (rgb) =>
      rgb.reduce((total, value, index) => {
        const c = value / 255;
        const lin = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        return total + lin * [0.2126, 0.7152, 0.0722][index];
      }, 0);
    // ion-button pinta su fondo en el shadow DOM (.button-native). Un fondo en
    // degradado aporta varios candidatos: se evalúa el peor de sus stops.
    const paints = (el) => {
      const native = el.tagName === "ION-BUTTON" && el.shadowRoot?.querySelector(".button-native");
      const style = getComputedStyle(native || el);
      const solid = parse(style.backgroundColor);
      const stops = (style.backgroundImage.match(/rgba?\([^)]+\)/g) ?? []).map(parse);
      return solid.a === 0 && stops.length ? stops : [solid];
    };
    const backgrounds = (node) => {
      let bases = [[255, 255, 255]];
      const stack = [];
      for (let el = node; el; el = el.parentElement) {
        const layer = paints(el);
        if (layer.some((c) => c.a > 0)) stack.push(layer);
        if (layer.every((c) => c.a === 1)) break;
      }
      for (const layer of stack.reverse()) {
        bases = layer.flatMap((c) => bases.map((base) => blend(c, base)));
      }
      return bases;
    };
    const opacity = (node) => {
      let value = 1;
      for (let el = node; el; el = el.parentElement) value *= +getComputedStyle(el).opacity;
      return value;
    };
    const issues = [];
    for (const box of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!el || seen.has(el) || !node.textContent.trim()) continue;
        seen.add(el);
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1 || style.visibility === "hidden") continue;
        if (el.closest("[hidden], .wl-sr-only, .wc-sr, .sr-only")) continue;
        const alpha = opacity(el);
        if (alpha < 0.05) continue;
        const ink = parse(style.color);
        const ratio = Math.min(
          ...backgrounds(el).map((bg) => {
            const fg = blend({ rgb: ink.rgb, a: ink.a * alpha }, bg);
            const levels = [luminance(fg), luminance(bg)];
            return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
          }),
        );
        const size = parseFloat(style.fontSize);
        if (size < 14 || ratio < 4.5) {
          issues.push(
            `${node.textContent.trim().slice(0, 28)} | ${el.className || el.tagName} | ${size}px | ${ratio.toFixed(2)}`,
          );
        }
      }
    }
    return issues;
  }, root);
}

test("AWA199-01 Nutrición: cabecera sin franja muerta y subtítulo legible", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await openNutrition(page);
  await settled(page);
  await shot(page, "nutrition-today");
  // La fibra vive dentro del héroe del día (N9: 4.ª barra), no suelta debajo.
  const fiber = page.locator(".wl-diet-summary .wl-diet-macro.is-fiber");
  await expect(fiber).toBeVisible();
  await expect(fiber).toContainText("Fiber");
  // Al final del scroll la sugerencia de Vita no queda bajo el compositor.
  for (const gap of await clearOfComposer(page, ".wl-diet-panel > :last-child, .wl-diet-vita")) {
    expect(gap).toBeGreaterThanOrEqual(12);
  }
  await shot(page, "nutrition-today-end");
  await page.locator(".wl-diet-scroll").evaluate((el) => el.scrollTo(0, 0));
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
  await settled(page);
  await shot(page, "nutrition-plan");
  expect(await overflowing(page, ".wl-diet-body")).toEqual([]);

  await page.locator('ion-segment-button[value="historial"]').click();
  await settled(page);
  await shot(page, "nutrition-history");
  expect(await overflowing(page, ".wl-diet-body")).toEqual([]);
  for (const gap of await clearOfComposer(page, ".wl-diet-panel > :last-child, .wl-diet-stats")) {
    expect(gap).toBeGreaterThanOrEqual(12);
  }
  await shot(page, "nutrition-history-end");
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
  // Sin foto previa la acción secundaria no dice «Repetir foto».
  await expect(button(dialog, "Tomar foto")).toBeVisible();
  await expect(button(dialog, "Repetir foto")).toHaveCount(0);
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
  // Pase 2: la siguiente comida pendiente se registra con «Registrar» en su fila.
  await page
    .getByRole("region", { name: t("Desayuno") })
    .getByRole("button", { name: t("Registrar"), exact: true })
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
  // En cualquier posición de scroll, el pie no se superpone al área desplazable.
  for (const position of [0, 300, 99_999]) {
    await scroller.evaluate((el, y) => el.scrollTo(0, y), position);
    await page.waitForTimeout(150);
    const gap = await scroller.evaluate((el) => {
      const footer = el.parentElement.querySelector(".wc-footer");
      return footer.getBoundingClientRect().top - el.getBoundingClientRect().bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(-1);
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
  const yes = form.getByRole("radio", { name: t("Sí"), exact: true });
  await yes.click();
  // Un único anillo: al tocar no aparece contorno exterior además del relleno.
  const ring = await yes.evaluate((el) => {
    const s = getComputedStyle(el);
    return { outline: s.outlineStyle === "none" || parseFloat(s.outlineWidth) === 0, shadow: s.boxShadow };
  });
  expect(ring.outline).toBe(true);
  expect(ring.shadow).toBe("none");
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
  // Sin media pantalla vacía: el bloque queda centrado en el alto disponible.
  const space = await page.evaluate(() => {
    const scroll = document.querySelector(".wc-scroll").getBoundingClientRect();
    const hero = document.querySelector(".wc-hero").getBoundingClientRect();
    const card = document.querySelector(".wc-done").getBoundingClientRect();
    return { above: hero.top - scroll.top, below: scroll.bottom - card.bottom };
  });
  expect(Math.abs(space.above - space.below)).toBeLessThanOrEqual(48);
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

test("AWA199-07 Texto legible: ≥ 14 px y contraste ≥ 4.5 en las pantallas revisadas", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await setUp(page, baseURL);
  const issues = {};
  const audit = async (name, root) => {
    await page.waitForTimeout(400);
    if (await page.locator(".wl-diet-panel").count()) await settled(page);
    issues[name] = await textAudit(page, root);
  };
  await openNutrition(page);
  await audit("today", ".wl-diet-body");
  await page.locator('ion-segment-button[value="plan"]').click();
  await expect(page.locator(".wl-diet-day").first()).toBeVisible();
  await audit("plan", ".wl-diet-body");
  await page.locator('ion-segment-button[value="historial"]').click();
  await audit("history", ".wl-diet-body");
  await page.locator('ion-segment-button[value="hoy"]').click();
  await page
    .getByRole("group", { name: t("Registrar rápido") })
    .getByText(t("Manual"), { exact: true })
    .click();
  await expect(page.locator("ion-modal.wl-diet-modal h2")).toBeVisible();
  await audit("manual", "ion-modal.wl-diet-modal .wl-diet-dialog");
  await page.keyboard.press("Escape");
  await expect(page.locator("ion-modal.wl-diet-modal.show-modal")).toHaveCount(0);

  await openCloseDay(page, { fromHome: false });
  await audit("close-day", ".wc-scroll, .wc-footer");
  console.log(JSON.stringify(issues, null, 1));
  for (const [name, list] of Object.entries(issues)) {
    expect(list, name).toEqual([]);
  }
});

test("AWA238-01 Cerrar el día: lo precargado se ve propuesto y se puede cambiar", async ({
  page,
  baseURL,
}) => {
  // Datos simulados: tres pasos del plan hechos hoy, entre ellos el ejercicio.
  // No se envía el cierre.
  await page.route(
    (url) => url.pathname === "/api/v1/people/me/protocol-rewards",
    (route) =>
      route.fulfill({
        json: {
          today: { localDate: "2026-11-29", steps: { exercise: 10, diet: 10, vitals: 10 }, bonus: 0, closed: false },
          balance: 30, legacyBalance: 0, level: 1, levelName: "Semilla",
          streak: 0, longestStreak: 0, history: [],
        },
      }),
  );
  await setUp(page, baseURL);
  await openCloseDay(page);
  const plan = page.locator('.wc-field[data-field="adherence"]');
  const exercise = page.locator('.wc-field[data-field="exercised"]');
  const exerciseGroup = page.getByRole("radiogroup", { name: t("¿Hiciste ejercicio hoy?") });
  await expect(plan).toHaveAttribute("data-prefilled", "true");
  await expect(exercise).toHaveAttribute("data-prefilled", "true");
  await expect(plan.locator("ion-radio-group")).toHaveAttribute("data-value", "most");
  await expect(exerciseGroup).toHaveAttribute("data-value", "yes");
  await expect(exercise.getByText(t("Precargado"), { exact: true })).toBeVisible();
  await expect(
    exercise.getByText(t("Según el ejercicio que registraste hoy. Toca otra opción si no fue así."), { exact: true }),
  ).toBeVisible();
  // La opción propuesta se distingue con trazo discontinuo.
  const style = await exercise
    .locator("ion-radio.radio-checked")
    .evaluate((el) => getComputedStyle(el).borderTopStyle);
  expect(style).toBe("dashed");
  await plan.scrollIntoViewIfNeeded();
  await shot(page, "close-day-prefilled");

  await exerciseGroup.getByText(t("Día sin ejercicio"), { exact: true }).click();
  await expect(exerciseGroup).toHaveAttribute("data-value", "no");
  await expect(exercise).not.toHaveAttribute("data-prefilled", "true");
  await expect(exercise.getByText(t("Precargado"), { exact: true })).toHaveCount(0);
  await expect(
    exercise.locator("ion-radio.radio-checked").evaluate((el) => getComputedStyle(el).borderTopStyle),
  ).resolves.toBe("solid");
  // El plan sigue propuesto mientras nadie lo toque.
  await expect(plan).toHaveAttribute("data-prefilled", "true");
  await shot(page, "close-day-prefilled-changed");
});
