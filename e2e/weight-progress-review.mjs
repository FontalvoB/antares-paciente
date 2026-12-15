// node e2e/weight-progress-review.mjs [outDir] — Peso e IMC con el progreso del motor: resumen, camino, hitos, semanas e historial.
// SIZE=375x667 cambia el tamaño. Escenarios: full, sparse, start (solo peso inicial), noheight (sin talla: sin IMC ni aviso), unavailable, error.
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/weight-progress";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://home-review.test";
const [width, height] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const start = Date.UTC(2026, 9, 27);
const iso = (day) => new Date(start + (day - 1) * 86_400_000).toISOString().slice(0, 10);
const TODAY = 49;

// Un pesaje cada dos o tres días, con algo de ruido: 82,0 → ~77,6 kg.
const days = Array.from({ length: 40 }, (_, i) => 2 + Math.round(i * 1.2)).filter((d, i, all) => all.indexOf(d) === i && d < TODAY);
const kg = (day) => Math.round((82 - day * 0.09 + Math.sin(day * 1.7) * 0.25) * 10) / 10;
const entriesAsc = days.map((day, i) => ({ date: iso(day), day, kg: kg(day), source: i === 5 ? "clinical" : "log" }))
  .map((entry, i, all) => ({ ...entry, deltaKg: i ? Math.round((entry.kg - all[i - 1].kg) * 100) / 100 : null }));
const weeksMap = new Map();
for (const entry of entriesAsc) weeksMap.set(Math.floor((entry.day - 1) / 7) + 1, [...(weeksMap.get(Math.floor((entry.day - 1) / 7) + 1) ?? []), entry.kg]);
const weeks = [...weeksMap].map(([week, list], i, all) => {
  const avgKg = Math.round(list.reduce((a, b) => a + b, 0) / list.length * 100) / 100;
  const before = i ? Math.round(all[i - 1][1].reduce((a, b) => a + b, 0) / all[i - 1][1].length * 100) / 100 : null;
  return { week, from: iso((week - 1) * 7 + 1), avgKg, count: list.length, deltaKg: before === null ? null : Math.round((avgKg - before) * 100) / 100 };
});
const current = entriesAsc.at(-1).kg;
const plan = [1, ...Array.from({ length: 52 }, (_, i) => (i + 1) * 7), 365].map((day) => ({ day, date: iso(day), kg: Math.round((82 - day * 0.075) * 100) / 100 }));
const full = {
  goal: "bajar", startDate: iso(1), today: TODAY, todayDate: iso(TODAY), startWeightKg: 82, targetWeightKg: 72, heightCm: 174,
  currentKg: current, lastWeighInDate: entriesAsc.at(-1).date, daysSinceWeighIn: TODAY - entriesAsc.at(-1).day,
  changeKg: Math.round((current - 82) * 100) / 100, changePct: Math.round((current - 82) / 82 * 1000) / 10, weeklyRateKg: -0.58,
  goalProgressPct: Math.round((82 - current) / 10 * 100), remainingKg: Math.round((current - 72) * 100) / 100,
  weighInsLast30Days: 14, weighInWeeksInARow: 6, projectedGoalDay: 301, projectedGoalDate: iso(301),
  bmi: { value: 25.6, category: "over" }, startBmi: { value: 27.1, category: "over" },
  bestWeekDeltaKg: -0.9, bestWeek: 3,
  milestones: [25, 50, 75, 100].map((pct) => ({ pct, reachedOn: pct === 25 ? iso(30) : pct === 50 ? iso(45) : null })),
  weeks, entries: [...entriesAsc].reverse(), plan,
};
const scenarios = {
  full: { status: 200, body: full },
  sparse: { status: 200, body: { ...full, entries: [{ ...entriesAsc[0] }], weeks: [weeks[0]], currentKg: entriesAsc[0].kg, weeklyRateKg: null, milestones: [],
    changeKg: -0.2, changePct: -0.2, goalProgressPct: 2, weighInsLast30Days: 1, weighInWeeksInARow: 1, projectedGoalDay: null, projectedGoalDate: null,
    bestWeek: null, bestWeekDeltaKg: null, daysSinceWeighIn: 12 } },
  start: { status: 200, body: { ...full, entries: [], weeks: [], milestones: [], currentKg: null, lastWeighInDate: null, daysSinceWeighIn: null,
    changeKg: null, changePct: null, weeklyRateKg: null, goalProgressPct: null, remainingKg: null, weighInsLast30Days: 0, weighInWeeksInARow: 0,
    projectedGoalDay: null, projectedGoalDate: null, bestWeek: null, bestWeekDeltaKg: null, bmi: null, startBmi: null } },
  noheight: { status: 200, body: { ...full, heightCm: null, bmi: null, startBmi: null } },
  unavailable: { status: 404, body: { error: "person_not_found" } },
  error: { status: 500, body: { error: "boom" } },
};
const browser = await webkit.launch();
for (const [name, scenario] of Object.entries(scenarios)) {
  const context = await browser.newContext({ viewport: { width, height }, locale: "es", timezoneId: "America/Bogota" });
  await installFixture(context, origin, "es", {
    supplements: true, timeZoneId: "America/Bogota", localDate: iso(TODAY),
    patientPlan: {
      objective: { goal: "def", initialWeightKg: 82, targetWeightKg: 72 },
      sync: { personId: "22222222-2222-4222-8222-222222222222", events: [],
        logs: (name === "start" ? [] : entriesAsc).map((e) => ({ day: e.day, date: e.date, adherence: 80, weightKg: e.kg, waistCm: null, completedExercise: true })) },
    },
  });
  await context.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/api/")) return route.fallback();
    const path = resolve(dist, "." + pathname);
    if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
    return route.fulfill({ path: resolve(dist, "index.html") });
  });
  let reads = 0;
  await context.route((url) => url.pathname === "/api/v1/people/me/plan/weight", (route) => {
    reads += 1;
    return route.fulfill({ status: scenario.status, json: scenario.body });
  });
  // La talla se pide solo en el cuestionario inicial: esta vista nunca la escribe.
  context.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname === "/api/v1/me/height") throw new Error("The weight view must not write the height");
  });
  await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({ json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" } }));
  await context.addInitScript(() => {
    const owner = "11111111-1111-4111-8111-111111111111";
    localStorage.setItem("wellness.reminder-preferences.v1." + owner, JSON.stringify({ protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false } }));
    localStorage.setItem("copp.ai-disclosure." + owner, JSON.stringify({ version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z" }));
    localStorage.setItem("wellness.plan.v1", JSON.stringify({ name: "Ana", goal: "def", goalOwner: owner, startDate: "2026-10-27", createdAt: "2026-10-27T15:00:00Z", totalDays: 365 }));
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${iso(TODAY)}T14:30:00Z`));
  await page.goto(origin);
  const tip = page.getByRole("button", { name: "Entendido", exact: true });
  await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});
  const tile = page.locator('[data-quick="weight"]');
  await expect(tile).toBeVisible({ timeout: 15000 });
  await tile.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(500);
  if (reads) throw new Error("The weight progress must not be read before the view opens");
  await tile.click();
  await expect(page.getByRole("heading", { name: "Peso e IMC" }).first()).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1200);
  if (!reads) throw new Error("The weight progress was never requested");

  if (name === "noheight") {
    await expect(page.getByText(/Falta tu talla/)).toHaveCount(0);
    await expect(page.getByLabel("Talla en cm")).toHaveCount(0);
  } else if (name === "full") {
    await expect(page.locator(".hm2-wt-height-fixed")).toContainText("Talla 1,74 m");
  }
  if (name === "start") {
    await expect(page.getByRole("heading", { name: "Tu ruta, paso a paso" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lo que tu plan espera" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Qué verás aquí" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tu progreso" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Peso meta" })).toHaveCount(0);
  } else if (name === "full" || name === "sparse" || name === "noheight") {
    await expect(page.getByRole("heading", { name: "Tu progreso" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tu camino" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Historial de pesajes" })).toBeVisible();
  } else {
    await expect(page.getByRole("heading", { name: "Tu progreso" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Tus últimos registros" })).toBeVisible();
  }
  // El contenedor con scroll es el ancestro del título que de verdad desborda (cambia entre Ionic y vistas propias).
  const heading = page.getByRole("heading", { name: "Peso e IMC" }).first();
  const handle = await heading.evaluateHandle((el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const root = node.shadowRoot?.querySelector(".inner-scroll");
      if (root && root.scrollHeight > root.clientHeight + 4) return root;
      if (node.scrollHeight > node.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
    }
    return document.scrollingElement;
  });
  const total = await handle.evaluate((node) => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }));
  for (let i = 0, y = 0; y < total.scrollHeight && i < 9; i += 1, y += total.clientHeight - 120) {
    await handle.evaluate((node, top) => { node.scrollTop = top; }, y);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${name}-${i}.png` });
  }
  await handle.evaluate((node) => { node.scrollTop = 0; });
  if (name === "full") {
    await page.locator('ion-segment-button[value="90"]').click();
    await page.waitForTimeout(400);
    await page.getByText("Ver todos los pesajes").scrollIntoViewIfNeeded();
    await page.getByText("Ver todos los pesajes").click();
    await expect(page.getByText("Ver menos")).toBeVisible();
  }
  console.log(`weight-progress ${name} OK (${width}x${height})`);
  await context.close();
}
await browser.close();
