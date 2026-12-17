// node e2e/symptoms-supplements-insights-review.mjs [outDir] — Síntomas (pestañas Registrar y Reportes, AWA-237) y Suplementos (constancia, calendario, por suplemento).
// SIZE=375x667 cambia el tamaño; BROWSER=chromium cambia el motor. Escenarios: full, empty (sin reportes), error (el resumen no llega).
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/symptoms-supplements";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://home-review.test";
const [width, height] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const TODAY = "2026-12-15";
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const at = (iso, hour) => `${iso}T${String(hour).padStart(2, "0")}:00:00Z`;

const effects = {
  today: TODAY, total: 14, last30Days: 9, open: 2, followUp: 3, resolved: 9,
  lastReportAt: at(addDays(TODAY, -2), 15), daysSinceLast: 2, trend: "fewer", last14Days: 3, previous14Days: 6,
  severityLast30Days: { mild: 5, moderate: 3, severe: 1 },
  topSymptoms: [
    { symptom: "Náuseas", count: 5, lastSeverity: "mild", peakSeverity: "moderate", lastAt: at(addDays(TODAY, -2), 15) },
    { symptom: "Dolor de cabeza", count: 3, lastSeverity: "moderate", peakSeverity: "moderate", lastAt: at(addDays(TODAY, -9), 15) },
    { symptom: "Mareo", count: 2, lastSeverity: "severe", peakSeverity: "severe", lastAt: at(addDays(TODAY, -20), 15) },
    { symptom: "Cansancio", count: 1, lastSeverity: "mild", peakSeverity: "mild", lastAt: at(addDays(TODAY, -30), 15) },
  ],
  weeks: [3, 5, 2, 0, 1, 4, 2, 1].map((count, i) => ({
    from: addDays("2026-10-26", i * 7 + 7), count, avgLevel: count ? 1.5 : null,
    peak: count === 0 ? null : count > 4 ? "severe" : count > 2 ? "moderate" : "mild",
  })),
  treatments: [{ treatmentId: "t1", name: "Semaglutida", count: 6 }, { treatmentId: "t2", name: "Metformina", count: 2 }],
  recent: [
    { id: "r1", symptom: "Náuseas", severity: "mild", status: "follow_up", occurredAt: at(addDays(TODAY, -2), 15), treatmentName: "Semaglutida",
      followUps: 1, teamNote: "Come porciones pequeñas y avísanos si sigue igual en tres días.", teamNoteAt: at(addDays(TODAY, -1), 10) },
    { id: "r2", symptom: "Dolor de cabeza", severity: "moderate", status: "resolved", occurredAt: at(addDays(TODAY, -9), 15), treatmentName: null, followUps: 0, teamNote: null, teamNoteAt: null },
    { id: "r3", symptom: "Mareo", severity: "severe", status: "open", occurredAt: at(addDays(TODAY, -20), 15), treatmentName: "Metformina", followUps: 0, teamNote: null, teamNoteAt: null },
  ],
  truncated: false,
  month: { from: "2026-12-01", reports: 6, days: 5, severe: 1, topSymptoms: ["Náuseas", "Dolor de cabeza", "Mareo"], previousReports: 8 },
  knownSymptoms: ["Cansancio"],
};
const states = ["taken", "taken", "partial", "taken", "missed", "none", "taken"];
const supplements = {
  today: TODAY, activeCount: 2,
  last7Days: { taken: 9, omitted: 2, unrecorded: 1, percent: 82 },
  last28Days: { taken: 38, omitted: 9, unrecorded: 5, percent: 81 },
  currentStreak: 4, bestStreak: 11, onTimePercent: 72, todayScheduled: 2, todayTaken: 1,
  days: Array.from({ length: 28 }, (_, i) => {
    const date = addDays(TODAY, i - 27);
    const state = i === 27 ? "today" : states[i % states.length];
    return { date, scheduled: 2, due: state === "today" ? 1 : 2, taken: state === "taken" ? 2 : state === "partial" ? 1 : 0,
      omitted: state === "missed" ? 2 : state === "partial" ? 1 : 0, unrecorded: state === "none" ? 2 : 0, state };
  }),
  supplements: [
    { treatmentId: "s1", name: "Vitamina D", unit: "UI", dosage: 1000, taken: 24, omitted: 3, percent: 89, lastTakenAt: at(addDays(TODAY, -1), 13),
      todayScheduled: 1, todayTaken: 1, tracked: true, daysRemaining: 5, expiresOn: "2027-02-01", lowStock: true },
    { treatmentId: "s2", name: "Omega 3", unit: "mg", dosage: 500, taken: 14, omitted: 6, percent: 70, lastTakenAt: at(TODAY, 13),
      todayScheduled: 1, todayTaken: 0, tracked: true, daysRemaining: 40, expiresOn: null, lowStock: false },
  ],
};
const scenarios = {
  full: { effects: { status: 200, body: effects }, supplements: { status: 200, body: supplements } },
  empty: {
    effects: { status: 200, body: { ...effects, total: 0, last30Days: 0, open: 0, followUp: 0, resolved: 0, lastReportAt: null, daysSinceLast: null, trend: null,
      last14Days: 0, previous14Days: 0, severityLast30Days: { mild: 0, moderate: 0, severe: 0 }, topSymptoms: [], weeks: effects.weeks.map((w) => ({ ...w, count: 0, avgLevel: null, peak: null })), treatments: [], recent: [] } },
    supplements: { status: 200, body: { ...supplements, last7Days: { taken: 0, omitted: 0, unrecorded: 0, percent: null }, last28Days: { taken: 0, omitted: 0, unrecorded: 0, percent: null },
      currentStreak: 0, bestStreak: 0, onTimePercent: null, todayTaken: 0, days: supplements.days.map((d, i) => ({ ...d, taken: 0, omitted: 0, unrecorded: 0, state: i === 27 ? "today" : "none" })),
      supplements: supplements.supplements.map((s) => ({ ...s, taken: 0, omitted: 0, percent: null, lastTakenAt: null, todayTaken: 0 })) } },
  },
  error: { effects: { status: 500, body: { error: "boom" } }, supplements: { status: 500, body: { error: "boom" } } },
};

// BROWSER=chromium si WebKit no arranca en la máquina.
const browser = await (process.env.BROWSER === "chromium" ? chromium : webkit).launch();
for (const [name, scenario] of Object.entries(scenarios)) {
  const context = await browser.newContext({ viewport: { width, height }, locale: "es", timezoneId: "America/Bogota" });
  await installFixture(context, origin, "es", { supplements: true, timeZoneId: "America/Bogota", localDate: TODAY });
  await context.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/api/")) return route.fallback();
    const path = resolve(dist, "." + pathname);
    if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
    return route.fulfill({ path: resolve(dist, "index.html") });
  });
  const reads = { effects: 0, supplements: 0 };
  await context.route((url) => url.pathname === "/api/v1/me/medications/effects/summary", (route) => {
    reads.effects += 1;
    return route.fulfill({ status: scenario.effects.status, json: scenario.effects.body });
  });
  await context.route((url) => url.pathname === "/api/v1/me/medications/supplements/summary", (route) => {
    reads.supplements += 1;
    return route.fulfill({ status: scenario.supplements.status, json: scenario.supplements.body });
  });
  await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({ json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" } }));
  await context.addInitScript(() => {
    const owner = "11111111-1111-4111-8111-111111111111";
    localStorage.setItem("wellness.reminder-preferences.v1." + owner, JSON.stringify({ protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false } }));
    localStorage.setItem("copp.ai-disclosure." + owner, JSON.stringify({ version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z" }));
    localStorage.setItem("wellness.plan.v1", JSON.stringify({ name: "Ana", goal: "def", goalOwner: owner, startDate: "2026-10-27", createdAt: "2026-10-27T15:00:00Z", totalDays: 365 }));
  });
  const page = await context.newPage();
  await page.goto(origin);
  const tip = page.getByRole("button", { name: "Entendido", exact: true });
  await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});

  const shoot = async (view, heading, ready) => {
    const title = page.getByRole("heading", { name: heading }).first();
    await expect(title).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(ready).first()).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(1500);
    const handle = await page.getByText(ready).first().evaluateHandle((el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        const root = node.shadowRoot?.querySelector(".inner-scroll");
        if (root && root.scrollHeight > root.clientHeight + 4) return root;
        if (node.scrollHeight > node.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
      }
      return document.scrollingElement;
    });
    if (process.env.DBG) console.log(view, await page.evaluate(() => [...document.querySelectorAll(".screen, .screen-scroll")].map((n) => `${n.className}|${getComputedStyle(n).opacity}|${n.getAttribute("style")}|${n.scrollTop}/${n.scrollHeight}`)));
    const total = await handle.evaluate((node) => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }));
    for (let i = 0, y = 0; y < total.scrollHeight && i < 9; i += 1, y += total.clientHeight - 120) {
      await handle.evaluate((node, top) => { node.scrollTop = top; }, y);
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${out}/${name}-${view}-${i}.png` });
    }
  };

  // --- Síntomas
  const sym = page.locator('[data-quick="symptoms"]');
  await expect(sym).toBeVisible({ timeout: 15000 });
  await sym.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(400);
  if (reads.effects) throw new Error("The symptom summary must not be read before the view opens");
  await sym.click();
  await shoot("symptoms", "Síntomas", "¿Qué sientes?");
  if (!reads.effects) throw new Error("The symptom summary was never requested");
  // Registrar: solo el formulario; el resumen y el historial viven en Reportes.
  await expect(page.getByRole("heading", { name: /^Tu mes de|^Tus reportes$/ })).toHaveCount(0);
  await page.locator('ion-segment-button[value="reports"]').click();
  if (name === "full") {
    await shoot("symptoms-reports", "Tu mes de diciembre", "Lo que más reportas");
    await expect(page.getByText("Menos que el mes pasado a esta altura")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Por semana" })).toBeVisible();
    await expect(page.getByLabel(/Semana del .*: 5 reportes/)).toBeVisible();
    await expect(page.getByText("Elegirlo al reportar no significa que sea la causa.")).toBeVisible();
    await expect(page.getByText("Come porciones pequeñas")).toBeVisible();
    await expect(page.getByText(/No es un diagnóstico/)).toBeVisible();
  } else if (name === "empty") {
    await shoot("symptoms-reports", "Aún no tienes reportes", "Registrar un síntoma");
    await page.getByRole("button", { name: "Registrar un síntoma" }).click();
    await expect(page.getByText("¿Qué sientes?")).toBeVisible();
  } else {
    await shoot("symptoms-reports", "Síntomas", "No pudimos cargar tu historial de reportes.");
    await page.locator('ion-segment-button[value="register"]').click();
    await expect(page.getByLabel("Síntoma").first()).toBeVisible();
  }
  await page.goto(origin);
  await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});

  // --- Suplementos
  const sup = page.locator('[data-quick="supplements"]');
  await expect(sup).toBeVisible({ timeout: 15000 });
  await sup.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await sup.click();
  await shoot("supplements", "Suplementos", "Tu rutina de hoy");
  if (!reads.supplements) throw new Error("The supplement summary was never requested");
  if (name === "full") {
    await expect(page.getByRole("heading", { name: "Tu constancia" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tu calendario" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Por suplemento" })).toBeVisible();
    await expect(page.getByText(/Alcanza para 5 días/)).toBeVisible();
  } else if (name === "error") {
    await expect(page.getByText("No pudimos cargar tu avance de suplementos.")).toBeVisible();
  }
  console.log(`symptoms-supplements ${name} OK (${width}x${height})`);
  await context.close();
}
await browser.close();
