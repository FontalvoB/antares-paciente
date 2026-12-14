// node e2e/home-pace-review.mjs [outDir] — Acelerar from Inicio (Para ahora) and Perfil: review sheet, hold-to-confirm and blocked states.
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/home-pace";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://home-review.test";
const option = (pace, kcal, goalDate) => ({ pace, kcal, goalDay: goalDate ? 300 : null, goalDate, endWeightKg: 74 });
const base = {
  goal: "def", ver: 3, today: 16, fromDay: 17, fromDate: "2026-12-15", floorKcal: 1200,
  current: option("s", 1870, null), faster: option("m", 1760, "2027-10-23"), fasterBlockers: [],
  fasterAvailableDay: null, fasterAvailableDate: null, slower: null, slowerBlockers: ["min_pace"],
  accelerationsUsed: 0, accelerationsLimit: 2,
};
const scenarios = {
  ready: base,
  waiting: { ...base, fasterBlockers: ["too_early"], fasterAvailableDate: "2026-12-28" },
  symptoms: { ...base, current: option("m", 1760, "2027-10-23"), faster: option("max", 1650, "2027-08-02"),
    fasterBlockers: ["symptoms"], slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 1 },
  goal: { ...base, goal: "masa", fasterBlockers: ["goal"] },
  noplan: null,
};
const browser = await webkit.launch();
for (const [name, review] of Object.entries(scenarios)) {
  for (const scheme of name === "ready" ? ["light", "dark"] : ["light"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es", timezoneId: "America/Bogota", colorScheme: scheme });
    await installFixture(context, origin, "es", { supplements: true, timeZoneId: "America/Bogota", localDate: "2026-12-14" });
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
    if (reads) throw new Error("The pace must not be read before the sheet opens");
    await page.screenshot({ path: `${out}/inicio-tile-${name}-${scheme}.png` });
    await tile.click();
    const sheet = page.locator("ion-modal.hm2-pace-sheet");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/pace-sheet-${name}-${scheme}.png` });
    console.log(name, scheme, "reads:", reads);
    if (name !== "ready" || scheme !== "light") {
      await sheet.getByRole("button", { name: "Cerrar" }).click();
      await expect(sheet).toBeHidden();
      // Perfil ofrece la misma hoja.
      await page.locator("[data-app-dock] .hm2-dock-item", { hasText: "Perfil" }).click();
      const row = page.locator("ion-button.pf-pace");
      await expect(row).toBeVisible({ timeout: 15000 });
      await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/perfil-row-${name}-${scheme}.png` });
      await row.click();
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/perfil-sheet-${name}-${scheme}.png` });
      const action = { goal: "Revisar mi objetivo", noplan: "Ver mi plan" }[name];
      if (action) {
        await sheet.getByRole("button", { name: action }).click();
        await expect(sheet).toBeHidden();
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${out}/after-action-${name}-${scheme}.png` });
      }
    }
    if (name === "ready" && scheme === "light") {
      const hold = sheet.locator("ion-button.hm2-pace-hold");
      await hold.click({ force: true });
      await page.waitForTimeout(300);
      if (posted) throw new Error("A single tap must not speed up the plan");
      await sheet.locator("ion-checkbox").click();
      // El botón se habilita en el siguiente fotograma.
      await expect(sheet.locator("ion-button.hm2-pace-hold")).not.toHaveClass(/button-disabled/);
      const box = await hold.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/pace-sheet-holding-${scheme}.png` });
      await page.waitForTimeout(1200);
      await page.mouse.up();
      await expect(sheet.getByText("Plan acelerado")).toBeVisible();
      console.log("posted", JSON.stringify(posted));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/pace-sheet-done-${scheme}.png` });
    }
    await context.close();
  }
}
await browser.close();
