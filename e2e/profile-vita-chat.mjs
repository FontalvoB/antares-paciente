// node e2e/profile-vita-chat.mjs [outDir] — Perfil: la fila "Chatea con Vita" abre el chat completo de Vita.
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/profile-vita";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://home-review.test";
const [width, height] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const browser = await webkit.launch();
const context = await browser.newContext({ viewport: { width, height }, locale: "es", timezoneId: "America/Bogota" });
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
await page.goto(origin);
const tip = page.getByRole("button", { name: "Entendido", exact: true });
await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});
await page.locator("[data-app-dock] .hm2-dock-item", { hasText: "Perfil" }).click();
const row = page.getByRole("button", { name: "Abrir chat con Vita" });
await expect(row).toBeVisible({ timeout: 15000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/1-profile-row.png` });
await row.click();
const dialog = page.getByRole("dialog");
await expect(dialog).toBeVisible({ timeout: 8000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/2-chat-open.png` });
console.log("profile-vita-chat OK");
await browser.close();
