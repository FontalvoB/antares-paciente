// node e2e/home-scroll-handoff.mjs [label] — frames of the Inicio scroll hand-off between the plan button and Brújula.
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const label = process.argv[2] ?? "now";
const out = process.env.HANDOFF_OUT ?? "/tmp";
const dist = resolve("dist");
const origin = "http://home-review.test";
const browser = await webkit.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 763 }, locale: "es", timezoneId: "America/Bogota", reducedMotion: "no-preference" });
await installFixture(context, origin, "es", { supplements: true, timeZoneId: "America/Bogota", localDate: "2026-12-14" });
await context.route(`${origin}/**`, async (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname.startsWith("/api/")) return route.fallback();
  const path = resolve(dist, "." + pathname);
  if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
  return route.fulfill({ path: resolve(dist, "index.html") });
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
await expect(page.locator(".hm2-compass-inline")).toBeVisible();
const tip = page.getByRole("button", { name: "Entendido", exact: true });
await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});
await expect(tip).toHaveCount(0);
await expect(page.locator(".hm2-plan-summary")).toHaveCSS("opacity", "1");
await page.waitForTimeout(600);
const start = await page.evaluate(async () => {
  const scroll = await document.querySelector(".hm2-content").getScrollElement();
  return document.querySelector(".hm2-compass-inline").getBoundingClientRect().top - scroll.getBoundingClientRect().top;
});
const frames = [];
for (let dy = Math.round(start) - 40; dy <= Math.round(start) + 120; dy += 8) {
  const state = await page.evaluate(async (dy) => {
    const scroll = await document.querySelector(".hm2-content").getScrollElement();
    scroll.scrollTop = dy;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const rootTop = scroll.getBoundingClientRect().top;
    const read = (sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top - rootTop), left: Math.round(r.left), width: Math.round(r.width), opacity: getComputedStyle(el).opacity, inert: el.hasAttribute("inert") };
    };
    return { dy, inline: read(".hm2-compass-inline"), fixed: read("nav.hm2-compass, .hm2-compass[slot=fixed]") };
  }, dy);
  frames.push(state);
  await page.waitForTimeout(260);
  if (state.inline.top < 40 && state.inline.top > -60) await page.screenshot({ path: `${out}/handoff-${label}-${String(dy).padStart(4, "0")}.png`, clip: { x: 0, y: 0, width: 390, height: 140 } });
}
for (const f of frames) console.log(f.dy, "inline", f.inline.top, f.inline.width, f.inline.opacity, "| fixed", f.fixed.top, f.fixed.width, f.fixed.opacity, f.fixed.inert ? "inert" : "SHOWN");
await browser.close();
