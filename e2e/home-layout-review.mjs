// node e2e/home-layout-review.mjs [after|before] [build-directory]
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect, webkit } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const phase = process.argv[2] ?? "after";
const dist = resolve(process.argv[3] ?? "dist");
const origin = "http://home-review.test";
const timeZoneId = "America/Bogota";
const browser = await (process.env.HOME_REVIEW_WEBKIT ? webkit.launch() : chromium.launch());
const capture = !process.env.HOME_REVIEW_NO_SCREENSHOTS;
const record = (date, value) => ({ date, value });
const loss = { lo: 62, hi: 66 };
const gain = { lo: 74, hi: 76 };
const weights = (target, first, latest) => ({
  heightCm: 170,
  metrics: [{
    code: "weight", unit: "kg", target,
    points: [record("2026-11-29", first), record("2026-12-13", latest)],
  }],
});

async function geometry(page) {
  return page.evaluate(async () => {
    const scroll = await document.querySelector(".hm2-content").getScrollElement();
    const bottom = (selector) => document.querySelector(selector)?.getBoundingClientRect().bottom;
    const controls = [...document.querySelectorAll("ion-button.hm2-goal, .hm2-day-signal, [data-quick], [data-explore-all], .hm2-protocol-step, .hm2-compass-inline .hm2-compass-primary, .hm2-remaining-trigger")].map((el) => {
      const native = el.shadowRoot?.querySelector('[part="native"]') ?? el;
      const { width, height } = native.getBoundingClientRect();
      return { width, height };
    });
    return {
      planBottom: bottom(".hm2-plan-region"),
      cardBottom: bottom(".hm2-hero"),
      stepsBottom: bottom(".hm2-protocol"),
      nowBottom: bottom(".hm2-compass-inline"),
      dockTop: document.querySelector(".app-dock").getBoundingClientRect().top,
      scrollTop: scroll.scrollTop,
      scrollX: scroll.scrollWidth - scroll.clientWidth,
      documentScrollX: document.documentElement.scrollWidth - innerWidth,
      localOverflows: [...document.querySelectorAll(".hm2-modules, .hm2-module-label, .hm2-protocol-label, .hm2-goal-top, .hm2-goal-now, .hm2-goal-ends, .hm2-hero-meta, .hm2-hero-main, .hm2-remaining-pill, .hm2-greeting, .hm2-signal-content, .hm2-metric-value, .wh-plan-progress-copy")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
      smallestTarget: Math.min(...controls.flatMap(({ width, height }) => [width, height])),
      labelSizes: [".hm2-module-label", ".hm2-protocol-label", ".hm2-hero-meta"].map((selector) => {
        const el = document.querySelector(selector);
        return el && parseFloat(getComputedStyle(el).fontSize);
      }),
    };
  });
}

// At the top of the scroll, Brújula docks over the plan button; centre it first.
async function planStep(page) {
  const step = page.locator(".hm2-compass-inline .hm2-compass-primary");
  await step.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await step.click({ trial: true });
}

async function review(width, height, lang, variant = "weight") {
  const context = await browser.newContext({
    viewport: { width, height }, colorScheme: "light", locale: lang, timezoneId: timeZoneId,
    reducedMotion: variant === "gain" ? "no-preference" : "reduce", geolocation: { latitude: 4.711, longitude: -74.072 },
  });
  try {
    await context.grantPermissions(["geolocation"], { origin });
    const patientPlan = ["onboarding", "recorded"].includes(variant) ? {
      sync: undefined,
      objective: { goal: "bajar", initialWeightKg: 76.5, targetWeightKg: 68 },
      ...(variant === "recorded" && { logStatus: "recorded", measuredWeightKg: 74 }),
    } : undefined;
    const weightHistory = variant === "empty" || patientPlan ? undefined
      : variant === "gain" ? weights(gain, 62, 68)
      : weights(["no-target", "saved"].includes(variant) ? null : loss, 74.6, 71.6);
    await installFixture(context, origin, lang, { supplements: true, timeZoneId, weightHistory, patientPlan, localDate: "2026-12-14" });
    await context.route(`${origin}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith("/api/")) return route.fallback();
      const path = resolve(dist, "." + pathname);
      if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
      return route.fulfill({ path: resolve(dist, "index.html") });
    });
    // The synthetic HTTP origin is not a secure context, even with permission granted.
    await context.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (success) => success({ coords: { latitude: 4.711, longitude: -74.072 } });
      const owner = "11111111-1111-4111-8111-111111111111";
      localStorage.setItem("wellness.reminder-preferences.v1." + owner, JSON.stringify({
        protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false },
      }));
      localStorage.setItem("copp.ai-disclosure." + owner, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z",
      }));
    });
    if (!patientPlan) await context.addInitScript(({ goal, targetWeightKg }) => {
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Ana", goal, targetWeightKg, goalOwner: "11111111-1111-4111-8111-111111111111",
        startDate: "2026-11-29", createdAt: "2026-11-29T15:00:00Z", totalDays: 365,
      }));
    }, { goal: variant === "gain" || variant === "empty" ? "masa" : "def", targetWeightKg: variant === "saved" ? 66 : null });
    await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({
      json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" },
    }));
    if (variant === "activity" || variant === "decline") {
      await context.route("**/api/v1/people/me/protocol-rewards", route => {
        const day = (localDate, steps) => ({ localDate, steps, bonus: 0, closed: false });
        const more = { exercise: 10, diet: 10, vitals: 10 };
        const less = { diet: 10 };
        const decline = variant === "decline";
        return route.fulfill({ json: {
          today: day("2026-12-14", {}), balance: 50, level: 1, levelName: "Semilla", streak: 0, longestStreak: 0,
          history: [day("2026-12-13", decline ? less : more), day("2026-12-06", decline ? more : less)],
        } });
      });
    }
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-14T14:30:00Z"));
    await page.goto(origin);
    await expect(page.locator(".hm2-location")).toContainText("Bogotá");
    await expect(page.locator(".hm2-compass-inline")).toBeVisible();
    await expect(page.getByRole("button", { name: patientPlan
      ? "Registrar tu producto de control de peso. 3 tomas hoy" : lang === "es" ? "Registrar suplemento o medicamento. 3 tomas hoy" : "Log a supplement or medication. 3 doses today", exact: true })).toBeEnabled();
    const tip = page.getByRole("button", { name: lang === "es" ? "Entendido" : "Got it", exact: true });
    if (await tip.isVisible()) await tip.click();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".hm2-plan-summary")).toHaveCSS("opacity", "1");
    await expect(page.locator(".hm2-modules")).toHaveCSS("opacity", "1");
    await expect(page.locator(".hm2-section-title ion-icon svg").first()).toBeVisible();
    await page.locator(".hm2-module-art").evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
    const goal = page.locator(".hm2-goal");
    if (phase === "after") {
      await expect(page.locator("[data-vita-home-composer]")).toHaveCount(0);
      await expect(page.locator(".hm2-now-section [data-quick]")).toHaveCount(0);
      if (variant === "gain") await expect(goal).toContainText("Subir masa muscular");
      if (variant === "weight") await expect(goal).toContainText(lang === "es" ? "Definición muscular" : "Muscle definition");
      await expect(page.locator(".hm2-head-row")).not.toContainText("Objetivo de hoy");
      if (patientPlan) {
        await expect(goal).toContainText("Bajar de peso");
        await expect(goal).toContainText("68 kg");
        await expect(goal).not.toContainText("Registra tu peso");
        await expect(goal).toContainText(variant === "onboarding" ? "Peso inicial" : "2,5 kg");
      }
      await expect(goal).toContainText(variant === "onboarding" ? "76,5kg" : variant === "recorded" ? "74kg"
        : variant === "empty" ? "Registra tu peso"
        : variant === "gain" ? "68kg" : lang === "es" ? "71,6kg" : "71.6kg");
      const progress = goal.locator(".hm2-goal-rail");
      if (variant === "empty" || variant === "no-target") {
        await expect(progress).toHaveCount(0);
        if (variant === "no-target") await expect(goal).toContainText(lang === "es" ? "3 kg desde 74,6 kg" : "3 kg since 74.6 kg");
      } else {
        await expect.poll(() => progress.evaluate((rail) => Number(rail.dataset.share)))
          .toBeCloseTo(variant === "onboarding" ? 0 : variant === "recorded" ? 2.5 / 8.5 : variant === "gain" ? 0.5 : 3 / 8.6);
      }
    }

    const suffix = `${width}-${lang}${variant === "weight" ? "" : "-" + variant}`;
    const screenshot = (extra = "") => page.screenshot({
      path: `/tmp/antares-home-v4-${phase}-${suffix}${extra}.png`, animations: "disabled",
    });
    if (capture) await screenshot();
    const initial = await geometry(page);
    console.log(suffix, initial);
    if (phase === "before") return;

    const assertReflow = (layout) => {
      assert.ok(layout.scrollX <= 0 && layout.documentScrollX <= 0, JSON.stringify(layout));
      assert.deepEqual(layout.localOverflows, []);
      assert.ok(layout.smallestTarget >= 44, JSON.stringify(layout));
    };
    assertReflow(initial);
    assert.equal(initial.scrollTop, 0);
    const signal = page.locator(".hm2-signal-content");
    await expect(page.locator(".hm2-head-row time")).toHaveCount(0);
    await expect(signal).not.toContainText(lang === "es" ? "Tu día" : "Your day");
    await expect(signal.locator(".hm2-signal-pulse")).toHaveCSS("animation-name", variant === "gain" ? "homeSignalPulse" : "none");
    // El objetivo va en su tarjeta, bajo el saludo y junto a la onda.
    const goalBox = await goal.boundingBox();
    const signalBox = await signal.boundingBox();
    assert.ok(signalBox.y < goalBox.y + goalBox.height && signalBox.x >= goalBox.x + goalBox.width);
    assert.notEqual(await goal.evaluate((el) => getComputedStyle(el.shadowRoot.querySelector('[part="native"]')).backgroundColor), "rgba(0, 0, 0, 0)");
    if (variant === "weight" || variant === "saved") {
      await expect(signal).toContainText(lang === "es" ? "3 kg más cerca" : "3 kg closer");
      await expect(page.locator(".hm2-day-signal")).toHaveCount(0);
      assert.equal((await geometry(page)).planBottom, initial.planBottom);
    }
    if (variant === "activity" || variant === "decline") {
      await expect(signal).toContainText(variant === "decline" ? /2 actividades menos\s*en 7 días/ : /2 actividades más\s*en 7 días/);
      await signal.click();
      await expect(signal).toContainText("3 kg más cerca");
    }
    await expect(signal).not.toContainText(/\bmin\b|ejercicio para hoy/);
    // Sin avance comparable, la onda muestra los datos de hoy: nunca queda vacía.
    await expect(signal.locator(".hm2-signal-reading")).toHaveCount(1);
    if (variant === "recorded") await expect(signal).toContainText("2,5 kg más cerca");
    if (width === 390) {
      assert.ok(initial.planBottom <= initial.dockTop, JSON.stringify(initial));
      assert.ok(initial.nowBottom <= initial.dockTop && initial.stepsBottom <= initial.dockTop);
      for (const control of await page.locator(".hm2-compass-inline .hm2-compass-primary, .hm2-protocol-step, .hm2-remaining-trigger").all()) {
        await control.click({ trial: true });
      }
      assert.equal((await geometry(page)).scrollTop, 0);
    }
    if (variant === "weight") {
      const style = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const enlarged = await geometry(page);
      assertReflow(enlarged);
      assert.deepEqual(enlarged.labelSizes, initial.labelSizes.map((size) => size * 2));
      if (capture) await screenshot("-200");
      // At shorter heights and larger text sizes, the plan remains reachable by vertical scrolling.
      await planStep(page);
      if (capture && width === 390) {
        await page.locator(".hm2-plan-region").evaluate(async (plan) => {
          const scroll = await document.querySelector(".hm2-content").getScrollElement();
          scroll.scrollTop += plan.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12;
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        await expect(page.locator(".hm2-plan-summary")).toHaveCSS("opacity", "1");
        await expect(page.locator(".hm2-plan-region")).toBeInViewport({ ratio: 1 });
        await screenshot("-200-plan");
      }
      await style.evaluate((node) => node.remove());
      if (width !== 390) await planStep(page);
    }
    if (width === 390 && lang === "es" && variant === "weight") {
      await page.locator(".hm2-content").evaluate(async (content) => {
        const scroll = await content.getScrollElement();
        scroll.scrollTop = 0;
      });
      await page.locator(".hm2-dock-vita").press("Shift+Enter");
      const panel = page.locator('[data-vita-panel="home"]');
      await panel.getByRole("button", { name: "Adjuntar al chat" }).click();
      const attachments = page.getByRole("dialog", { name: "Adjuntar al chat", exact: true });
      for (const name of ["Tomar foto", "Fotos", "Archivo"]) {
        await expect(attachments.getByRole("button", { name, exact: true })).toBeVisible();
      }
      await attachments.getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(attachments).toBeHidden();
      await panel.getByRole("button", { name: "Cerrar Vita" }).click();
      await expect(panel).toBeHidden();
      await expect(goal).toBeVisible();
    }
    if (variant === "gain" || variant === "empty" || patientPlan) {
      await goal.click();
      await expect(page.getByRole("heading", { name: "Peso e IMC", exact: true })).toBeVisible();
      if (patientPlan) {
        await expect(page.locator(".hm2-wt-goal-range")).toContainText("68 kg");
        await expect(page.locator("#hm2-wt-hero-label")).toHaveText(variant === "onboarding" ? "Peso inicial" : "Último registro");
        if (capture) await screenshot("-weight");
      }
    }
  } finally {
    await context.close();
  }
}

try {
  for (const [width, height] of [[390, 763], [320, 700], [375, 647]]) {
    for (const lang of ["es", "en"]) await review(width, height, lang);
  }
  if (phase === "after") {
    for (const variant of ["empty", "gain", "no-target", "saved", "onboarding", "recorded", "activity", "decline"]) await review(390, 763, "es", variant);
  }
} finally {
  await browser.close();
}
