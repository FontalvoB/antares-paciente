// node e2e/home-explora-review.mjs [before|after] [build-directory] [screenshot-directory]
// Opcional: HOME_EXPLORA_ENGINE=webkit (guion español como en iOS) y HOME_EXPLORA_SIZE=375x667.
// HOME-EXPLORA: Para ahora solo con «Tu plan de hoy» y Explora como rejilla de 12 módulos.
// Captura Inicio completo y la sección Explora (claro/oscuro, texto normal/grande) y mide su altura.
import assert from "node:assert/strict";
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect, webkit } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const phase = process.argv[2] ?? "after";
const dist = resolve(process.argv[3] ?? "dist");
const out = process.argv[4] ? resolve(process.argv[4]) : null;
const origin = "http://home-explora.test";
const timeZoneId = "America/Bogota";
const engine = process.env.HOME_EXPLORA_ENGINE === "webkit" ? webkit : chromium;
const [W, H] = (process.env.HOME_EXPLORA_SIZE ?? "390x844").split("x").map(Number);
const browser = await engine.launch();

/** Los 12 módulos de la rejilla, en el orden pedido (fixture con suplementos activos y plan sin bajar de peso). */
const GRID = [
  ["vitals", "Conectar dispositivo"],
  ["medications", "Control de medicamentos"],
  ["exercise", "Plan de ejercicios"],
  ["assessments", "Evaluación de bienestar"],
  ["nutrition", "Plan nutricional"],
  ["weight", "Salud"],
  ["symptoms", "Síntomas"],
  ["supplements", "Suplementos"],
  ["pace", "Acelerar"],
  ["goal", "Cambiar objetivo"],
  ["year", "Progreso"],
  ["community", "Comunidad"],
];

async function open({ width, height, scheme, largeText }) {
  const context = await browser.newContext({
    viewport: { width, height }, colorScheme: scheme, locale: "es", timezoneId: timeZoneId, reducedMotion: "reduce",
  });
  await installFixture(context, origin, "es", { supplements: true, timeZoneId, localDate: "2026-12-14" });
  await context.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/api/")) return route.fallback();
    const path = resolve(dist, "." + pathname);
    if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
    return route.fulfill({ path: resolve(dist, "index.html") });
  });
  await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({
    json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" },
  }));
  await context.addInitScript(() => {
    const owner = "11111111-1111-4111-8111-111111111111";
    localStorage.setItem("wellness.reminder-preferences.v1." + owner, JSON.stringify({
      protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false },
    }));
    localStorage.setItem("copp.ai-disclosure." + owner, JSON.stringify({
      version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z",
    }));
    localStorage.setItem("wellness.plan.v1", JSON.stringify({
      name: "Ana", goal: "def", goalOwner: owner, startDate: "2026-11-29", createdAt: "2026-11-29T15:00:00Z", totalDays: 365,
    }));
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-14T14:30:00Z"));
  await page.goto(origin);
  await expect(page.getByRole("heading", { name: "Para ahora", exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".hm2-plan-summary")).toHaveCSS("opacity", "1");
  const tip = page.getByRole("button", { name: "Entendido", exact: true });
  if (await tip.isVisible()) await tip.click();
  if (largeText) await page.addStyleTag({ content: "html { font-size: 130% }" });
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  // Las imágenes diferidas (`loading="lazy"`) fuera de vista no resuelven decode(): se espera como máximo 3 s.
  await page.locator("img").evaluateAll((images) => Promise.race([
    Promise.all(images.map((img) => img.decode().catch(() => null))),
    new Promise((done) => setTimeout(done, 3000)),
  ]));
  return { context, page, errors };
}

const scrollHeight = (page) => page.evaluate(async () => (await document.querySelector(".hm2-content").getScrollElement()).scrollHeight);

async function assertAfter(page) {
  // Para ahora: solo «Tu plan de hoy», sin accesos ni «Ver todo».
  const now = page.getByRole("region", { name: "Para ahora", exact: true });
  await expect(now.locator(".hm2-plan-summary")).toHaveCount(1);
  await expect(page.locator(".hm2-quick-action, .hm2-quick, [data-quick-all]")).toHaveCount(0);

  // Explora: «Ver todo ›» abre la hoja de Explorar.
  const explore = page.getByRole("region", { name: "Explora", exact: true });
  const seeAll = explore.getByRole("button", { name: "Ver todo en Explorar", exact: true });
  await expect(seeAll).toBeVisible();
  const box = await seeAll.evaluate((el) => el.getBoundingClientRect().toJSON());
  assert.ok(box.height >= 44 && box.width >= 44, `«Ver todo» mide ${box.width}×${box.height}`);

  // Rejilla 3 × 4 en el orden pedido, con alturas iguales.
  const tiles = explore.locator("[data-module]");
  await expect(tiles).toHaveCount(12);
  assert.deepEqual(await tiles.evaluateAll((els) => els.map((el) => el.dataset.module)), GRID.map(([id]) => id));
  assert.deepEqual(await explore.locator(".hm2-module-label").allTextContents(), GRID.map(([, label]) => label));
  const rects = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  const tops = [...new Set(rects.map((r) => Math.round(r.top)))];
  assert.equal(tops.length, 4, `filas: ${tops}`);
  const heights = [...new Set(rects.map((r) => Math.round(r.height)))];
  assert.equal(heights.length, 1, `alturas: ${heights}`);
  assert.ok(rects.every((r) => r.height >= 44 && r.width >= 44));
  // El texto centrado desborda por ambos lados y scrollWidth solo ve el derecho: se mide la tinta real.
  const overflow = await explore.locator(".hm2-module-label").evaluateAll((els) => els.flatMap((el) => {
    const cell = el.closest("ion-button").getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const ink = range.getBoundingClientRect();
    return ink.left < cell.left - 0.5 || ink.right > cell.right + 0.5 ? [`${el.textContent} ${ink.width.toFixed(1)}/${cell.width.toFixed(1)}`] : [];
  }));
  assert.deepEqual(overflow, []);
  // Los accesos que venían de Para ahora conservan su nombre accesible y su estado.
  await expect(explore.getByRole("button", { name: "Registrar suplemento o medicamento. 3 tomas hoy", exact: true })).toBeEnabled();
  await expect(explore.getByRole("button", { name: "Registrar síntomas", exact: true })).toBeVisible();
  await expect(explore.getByRole("button", { name: "Acelerar tu plan", exact: true })).toBeVisible();
  await expect(explore.getByRole("button", { name: /^Salud\. / })).toBeVisible();

  // Próximamente debajo, en tarjetas grandes con «Avisar».
  const soon = explore.locator(".hm2-soon-card");
  await expect(soon).toHaveCount(3);
  await expect(soon.getByRole("button", { name: /Avisar/ })).toHaveCount(3);
  const lastTile = rects.at(-1).bottom;
  const firstSoon = await soon.first().evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(firstSoon > lastTile);
  // Vita flotante no tapa la última tarjeta al final del scroll.
  await page.evaluate(async () => {
    const scroll = await document.querySelector(".hm2-content").getScrollElement();
    scroll.scrollTop = scroll.scrollHeight;
  });
  const last = await soon.last().evaluate((el) => el.getBoundingClientRect().bottom);
  const dock = await page.locator(".app-dock").evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(last <= dock, `última tarjeta ${last} bajo el dock ${dock}`);

  // Abre la hoja de Explorar.
  await seeAll.click();
  await expect(page.locator("#xp-title")).toHaveText("Explorar");
  await expect(page.getByRole("searchbox", { name: "Busca o pregúntale a Vita" }).or(page.getByLabel("Busca o pregúntale a Vita")).first()).toBeVisible();
}

const report = [];
try {
  if (out) await mkdir(out, { recursive: true });
  for (const scheme of ["light", "dark"]) {
    for (const largeText of [false, true]) {
      const tag = `${phase}-${W}${engine === webkit ? "-webkit" : ""}-${scheme}${largeText ? "-texto-grande" : ""}`;
      const { context, page, errors } = await open({ width: W, height: H, scheme, largeText });
      try {
        const height = await scrollHeight(page);
        report.push({ tag, height });
        if (out) {
          await page.setViewportSize({ width: W, height });
          await page.waitForTimeout(150);
          await page.screenshot({ path: `${out}/inicio-${tag}.png` });
          const section = page.locator(".hm2-section-discovery");
          await section.scrollIntoViewIfNeeded();
          await section.screenshot({ path: `${out}/explora-${tag}.png` });
          await page.setViewportSize({ width: W, height: H });
        }
        if (phase === "after") await assertAfter(page);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  }
  if (phase === "after") {
    // Pantalla más pequeña: la rejilla sigue en 3 columnas, sin desbordes ni a 130 %.
    const { context, page } = await open({ width: 320, height: 640, scheme: "light", largeText: true });
    try {
      await assertAfter(page);
      const scrollX = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.equal(scrollX, 0);
    } finally {
      await context.close();
    }
    // Aire visible entre tarjetas: igual en 390 y 428 con la raíz de 17 px de iOS, y con texto más grande (23 px).
    const gaps = [];
    for (const [width, root] of [[390, 17], [428, 17], [390, 23]]) {
      const phone = await open({ width, height: 844, scheme: "light" });
      try {
        await phone.page.addStyleTag({ content: `html { font-size: ${root}px }` });
        const row = await phone.page.locator(".hm2-module-card").evaluateAll((els) => els.slice(0, 3).map((el) => el.getBoundingClientRect().toJSON()));
        gaps.push(row[1].left - row[0].right, row[2].left - row[1].right);
      } finally {
        await phone.context.close();
      }
    }
    assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 0.5, `aire entre tarjetas: ${gaps.map((gap) => gap.toFixed(1))}`);
  }
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
