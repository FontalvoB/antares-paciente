// node e2e/home-pace-review.mjs [outDir] — Acelerar from Inicio (Para ahora) and Perfil: full view, hold-to-confirm and blocked states.
// SIZE=375x667 cambia el tamaño de pantalla.
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/home-pace";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://home-review.test";
const [width, height] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const option = (pace, kcal, goalDate) => ({ pace, kcal, goalDay: goalDate ? 300 : null, goalDate, endWeightKg: 74 });
const base = {
  goal: "def", ver: 3, today: 16, fromDay: 17, fromDate: "2026-12-15", floorKcal: 1200,
  current: option("s", 1870, null), faster: option("m", 1760, "2027-10-23"), fasterBlockers: [],
  fasterAvailableDay: null, fasterAvailableDate: null, slower: null, slowerBlockers: ["min_pace"],
  accelerationsUsed: 0, accelerationsLimit: 2,
};
const scenarios = {
  ready: { ...base, current: { ...option("s", 1870, null), endWeightKg: 77.4 }, faster: { ...option("m", 1760, "2027-10-23"), endWeightKg: 72 } },
  waiting: { ...base, fasterBlockers: ["too_early"], fasterAvailableDate: "2026-12-28" },
  symptoms: { ...base, current: option("m", 1760, "2027-10-23"), faster: option("max", 1650, "2027-08-02"),
    fasterBlockers: ["symptoms"], slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 1 },
  cooldown: { ...base, current: option("m", 1760, "2027-10-23"), faster: option("max", 1650, "2027-08-02"),
    fasterBlockers: ["cooldown"], fasterAvailableDay: 25, fasterAvailableDate: "2026-12-23",
    slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 1 },
  goal: { ...base, goal: "masa", fasterBlockers: ["goal"] },
  noplan: null,
};
const browser = await webkit.launch();
for (const [name, review] of Object.entries(scenarios)) {
  for (const scheme of name === "ready" ? ["light", "dark"] : ["light"]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: "es", timezoneId: "America/Bogota", colorScheme: scheme });
    await installFixture(context, origin, "es", {
      supplements: true, timeZoneId: "America/Bogota", localDate: "2026-12-14",
      // Último pesaje y meta del plan: con ellos la vista dibuja el camino al peso meta.
      patientPlan: {
        objective: { goal: "def", initialWeightKg: 82, targetWeightKg: 72 },
        sync: { personId: "22222222-2222-4222-8222-222222222222", events: [],
          logs: [{ day: 14, date: "2026-12-12", adherence: 80, weightKg: 80.2, waistCm: null, completedExercise: true }] },
      },
    });
    await context.route(`${origin}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith("/api/")) return route.fallback();
      const path = resolve(dist, "." + pathname);
      if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
      return route.fulfill({ path: resolve(dist, "index.html") });
    });
    let posted = null;
    let reads = 0;
    await context.route((url) => url.pathname === "/api/v1/people/me/plan/pace", (route) => {
      if (route.request().method() === "POST") {
        posted = route.request().postDataJSON();
        return route.fulfill({ json: { ...review, ver: 4, current: review.faster, faster: option("max", 1650, "2027-08-02"),
          fasterBlockers: ["cooldown"], fasterAvailableDate: "2026-12-29", slower: review.current, slowerBlockers: [], accelerationsUsed: 1 } });
      }
      reads += 1;
      if (!review) return route.fulfill({ status: 404, json: { error: "person_not_found" } });
      return route.fulfill({ json: review });
    });
    await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({ json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" } }));
    await context.addInitScript(() => {
      const owner = "11111111-1111-4111-8111-111111111111";
      localStorage.setItem("wellness.reminder-preferences.v1." + owner, JSON.stringify({ protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false } }));
      localStorage.setItem("copp.ai-disclosure." + owner, JSON.stringify({ version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z" }));
      localStorage.setItem("wellness.plan.v1", JSON.stringify({ name: "Ana", goal: "def", goalOwner: owner, startDate: "2026-11-29", createdAt: "2026-11-29T15:00:00Z", totalDays: 365 }));
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-14T14:30:00Z"));
    await page.goto(origin);
    const tip = page.getByRole("button", { name: "Entendido", exact: true });
    await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});
    const tile = page.locator('[data-quick="pace"]');
    await expect(tile).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-quick="emergency"]')).toHaveCount(0);
    await tile.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(700);
    if (reads) throw new Error("The pace must not be read before the view opens");
    await page.screenshot({ path: `${out}/inicio-tile-${name}-${scheme}.png` });
    await tile.click();
    const view = page.locator('[data-patient-screen="wellness-pace"]').last();
    const scroller = view.locator(".hm2-page-scroll");
    await expect(view.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15000 });
    await expect(view.locator(".hm2-pc-skel")).toHaveCount(0);
    /** Recorre la vista de arriba abajo, una captura por pantalla. */
    const capture = async (label) => {
      await page.waitForTimeout(600);
      const inner = await scroller.evaluate((el) => (el.shadowRoot?.querySelector(".inner-scroll") ? "ion" : "dom"));
      const move = (top) => scroller.evaluate(async (el, [y, kind]) => {
        const node = kind === "ion" ? await el.getScrollElement() : el;
        node.scrollTop = y;
        return { max: node.scrollHeight - node.clientHeight, step: node.clientHeight, wide: node.scrollWidth - node.clientWidth };
      }, [top, inner]);
      const { max, step, wide } = await move(0);
      if (wide > 1) throw new Error(`${label}: the view scrolls sideways by ${wide}px`);
      for (let index = 0, top = 0; ; index += 1, top += Math.max(200, step - 140)) {
        await move(Math.min(top, max));
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${out}/${label}-${scheme}-${index + 1}.png` });
        if (top >= max) break;
      }
      await move(0);
    };
    await capture(`pace-${name}`);
    console.log(name, scheme, "reads:", reads);
    // Cada nivel se toca: abre una hoja que lo explica y lleva al paso correcto, nunca cambia el ritmo.
    if (review && ["ready", "symptoms", "waiting", "cooldown"].includes(name)) {
      await view.locator(".hm2-pc-ladder-btn", { hasText: name === "ready" ? "Moderado" : "Intenso" }).click();
      const sheet = page.locator("ion-modal.hm2-pc-sheet");
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/pace-level-${name}-${scheme}.png` });
      if (name === "ready") {
        await sheet.getByRole("button", { name: "Revisar y confirmar" }).click();
        await expect(sheet).toBeHidden();
        await expect(view.locator("#hm2-pc-confirm")).toBeFocused();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${out}/pace-level-confirm-${scheme}.png` });
      } else {
        await sheet.getByRole("button", { name: "Entendido" }).click();
        await expect(sheet).toBeHidden();
      }
      if (posted) throw new Error("Tapping a level must not change the pace");
    }
    const action = { goal: "Revisar mi objetivo", noplan: "Ver mi plan" }[name];
    if (action) {
      await view.getByRole("button", { name: action }).click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/after-action-${name}-${scheme}.png` });
    }
    if (name === "cooldown") {
      // Atrás vuelve a Inicio y Perfil ofrece la misma vista.
      await page.getByRole("button", { name: "Volver a Inicio", exact: true }).last().click();
      await expect(tile).toBeVisible();
      await page.locator("[data-app-dock] .hm2-dock-item", { hasText: "Perfil" }).click();
      const row = page.locator("ion-button.pf-pace:not(.pf-vita)");
      await expect(row).toBeVisible({ timeout: 15000 });
      await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/perfil-row-${scheme}.png` });
      await row.click();
      await expect(view.getByRole("heading", { level: 1, name: "Ritmo de tu plan" })).toBeVisible();
      await view.locator("ion-button.hm2-pc-slower").click();
      const alert = page.locator("ion-alert");
      await expect(alert).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/pace-slower-alert-${scheme}.png` });
      await alert.getByRole("button", { name: "Cancelar" }).click();
      await expect(alert).toBeHidden();
      if (posted) throw new Error("Cancelling must not change the pace");
    }
    if (name === "ready") {
      const hold = view.locator("ion-button.hm2-pace-hold");
      await hold.click({ force: true });
      await page.waitForTimeout(300);
      if (posted) throw new Error("A single tap must not speed up the plan");
      await view.locator("ion-checkbox").scrollIntoViewIfNeeded();
      await view.locator("ion-checkbox").click();
      // El botón se habilita en el siguiente fotograma.
      await expect(hold).not.toHaveClass(/button-disabled/);
      await hold.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(500);
      const box = await hold.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/pace-holding-${scheme}.png` });
      await page.waitForTimeout(1200);
      await page.mouse.up();
      await expect(view.getByRole("heading", { level: 1, name: "Plan acelerado" })).toBeVisible();
      console.log("posted", JSON.stringify(posted));
      await capture("pace-done");
    }
    await context.close();
  }
}
await browser.close();
