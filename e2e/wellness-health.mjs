// node e2e/wellness-health.mjs [outDir] — Salud (AWA-217 F1): peso, IMC con la tabla de la OMS, medidas y enlaces.
// Usa dist/ (npm run build). SIZE=375x667 cambia el tamaño; SCHEME=dark, el esquema. Escenarios:
//   full       estatura y medidas del equipo: IMC con categoría, hoja, índice cintura/cadera, enlaces a Vitales y Progreso.
//   noheight   sin estatura en ninguna fuente: no hay IMC ni categoría, solo el estado vacío.
//   minor      17 años: IMC sin categoría y aviso de que la tabla de adultos no aplica.
//   nomeasures sin mediciones clínicas: cada fila dice quién la registra, sin índice.
// En full también cambia a lb · in en «Unidades»: peso y cintura cambian, el IMC sigue en kg/m² y la preferencia persiste.
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, expect } from "playwright/test";
import { SENSITIVE_CONSENT_VERSION } from "./consent-version.mjs";
import { installFixture } from "./fixtures/kan173.mjs";

const out = process.argv[2] ?? "/tmp/wellness-health";
await mkdir(out, { recursive: true });
const dist = resolve("dist");
const origin = "http://health-review.test";
const [width, height] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const start = Date.UTC(2026, 9, 27);
const iso = (day) => new Date(start + (day - 1) * 86_400_000).toISOString().slice(0, 10);
const TODAY = 49;
const owner = "11111111-1111-4111-8111-111111111111";

const weighIns = [2, 9, 16, 23, 30, 37, 44, 47].map((day, i) => ({ day, date: iso(day), kg: Math.round((82 - i * 0.6) * 10) / 10 }));
const current = weighIns.at(-1).kg;
const progress = (heightCm) => ({
  goal: "bajar", startDate: iso(1), today: TODAY, todayDate: iso(TODAY), startWeightKg: 82, targetWeightKg: 72, heightCm,
  currentKg: current, lastWeighInDate: weighIns.at(-1).date, daysSinceWeighIn: TODAY - weighIns.at(-1).day,
  changeKg: Math.round((current - 82) * 100) / 100, changePct: -5.1, weeklyRateKg: -0.6, goalProgressPct: 42,
  remainingKg: Math.round((current - 72) * 100) / 100, weighInsLast30Days: 4, weighInWeeksInARow: 6,
  projectedGoalDay: 200, projectedGoalDate: iso(200), bmi: null, startBmi: null, bestWeekDeltaKg: -0.6, bestWeek: 2,
  milestones: [], weeks: [], entries: [...weighIns].reverse().map((e) => ({ ...e, source: "log", deltaKg: null })), plan: [],
});
const measurement = (metricCode, value, day, unit = "cm", source = "professional") => ({
  id: `${metricCode}-${day}`, metricCode, metricName: metricCode, value, unitCode: unit, unitSymbol: unit,
  observedAt: `${iso(day)}T10:00:00-05:00`, source, status: "confirmed",
});
const clinical = [
  measurement("height", 174, 3),
  measurement("waist", 94, 20), measurement("waist", 92, 45),
  measurement("hip", 104, 45),
  measurement("wrist", 17, 3, "cm", "mobile"),
  measurement("body_fat", 29, 45, "%"),
];
const scenarios = {
  full: { items: clinical, heightCm: 174 },
  noheight: { items: clinical.filter(({ metricCode }) => metricCode !== "height"), heightCm: null },
  minor: { items: clinical, heightCm: 174, dateOfBirth: "2009-06-01T00:00:00" },
  nomeasures: { items: [], heightCm: 174 },
};

const browser = await webkit.launch();
for (const [name, scenario] of Object.entries(scenarios)) {
  const context = await browser.newContext({ viewport: { width, height }, locale: "es", timezoneId: "America/Bogota", colorScheme: process.env.SCHEME ?? "light" });
  await installFixture(context, origin, "es", {
    supplements: true, timeZoneId: "America/Bogota", localDate: iso(TODAY),
    patientPlan: {
      objective: { goal: "def", initialWeightKg: 82, targetWeightKg: 72 },
      sync: { personId: "22222222-2222-4222-8222-222222222222", events: [],
        logs: weighIns.map((e) => ({ day: e.day, date: e.date, adherence: 80, weightKg: e.kg, waistCm: null, completedExercise: true })) },
    },
  });
  await context.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/api/")) return route.fallback();
    const path = resolve(dist, "." + pathname);
    if ((await stat(path).catch(() => null))?.isFile()) return route.fulfill({ path });
    return route.fulfill({ path: resolve(dist, "index.html") });
  });
  // Rutas registradas después del fixture: Playwright las consulta primero.
  await context.route((url) => url.pathname === "/api/v1/people/me/plan/weight", (route) =>
    route.fulfill({ json: progress(scenario.heightCm) }));
  let measurementReads = 0;
  await context.route((url) => url.pathname === "/api/v1/me/measurements", async (route) => {
    measurementReads += 1;
    // Respuesta lenta, como en el dispositivo: la lista pasa por «cargando».
    await new Promise((done) => setTimeout(done, 800));
    return route.fulfill({ json: { items: scenario.items, nextCursor: null, hasNextPage: false } });
  });
  if (scenario.dateOfBirth) {
    await context.route((url) => url.pathname === "/api/v1/me/patient-profile", (route) => route.fulfill({ json: {
      patientId: owner, firstName: "Ana", lastName: "QA", documentNumber: "QA", email: "qa@example.invalid",
      phone: "+12025550101", emergencyPhone: "+12025550102", dateOfBirth: scenario.dateOfBirth,
    } }));
  }
  // Fase 1 es de solo lectura: Salud no escribe medidas ni estatura.
  const writes = [];
  context.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== "GET" && /^\/api\/v1\/me\/(measurements|height)/.test(pathname)) writes.push(pathname);
  });
  await context.route("https://api.bigdatacloud.net/**", (route) => route.fulfill({ json: { city: "Bogotá" }, headers: { "access-control-allow-origin": "*" } }));
  await context.addInitScript(({ id, consentVersion }) => {
    // Consentimiento de datos sensibles ya aceptado (si no, el muro tapa Inicio).
    localStorage.setItem(`copp.wellness-privacy.audit.v1.2026-11-29T15:00:00.000Z.00000000.e2e`, JSON.stringify({
      action: "accepted", actor: id, scope: "sensitive-data", version: consentVersion,
      acceptedAt: "2026-11-29T15:00:00.000Z", at: "2026-11-29T15:00:00.000Z",
    }));
    localStorage.setItem("wellness.reminder-preferences.v1." + id, JSON.stringify({ protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false } }));
    localStorage.setItem("copp.ai-disclosure." + id, JSON.stringify({ version: "2026-11-21-health", acceptedAt: "2026-11-29T15:00:00Z" }));
    localStorage.setItem("wellness.plan.v1", JSON.stringify({ name: "Ana", goal: "def", goalOwner: id, sex: "F", startDate: "2026-10-27", createdAt: "2026-10-27T15:00:00Z", totalDays: 365 }));
  }, { id: owner, consentVersion: SENSITIVE_CONSENT_VERSION });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${iso(TODAY)}T14:30:00Z`));
  await page.goto(origin);
  const tip = page.getByRole("button", { name: "Entendido", exact: true });
  await tip.waitFor({ timeout: 4000 }).then(() => tip.click(), () => {});
  const tile = page.locator('[data-quick="weight"]');
  await expect(tile).toBeVisible({ timeout: 15000 });
  await tile.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await tile.click();

  const title = page.getByRole("heading", { level: 1, name: "Salud" });
  await expect(title).toBeVisible({ timeout: 8000 });
  // El encabezado lleva la marca común del módulo (la báscula de Inicio), como el resto de módulos.
  await expect(title.locator('.ui-module-mark[data-module="weight"][aria-hidden="true"]')).toHaveCount(1);
  await expect(page.locator(".hm2-weight-page img")).toHaveCount(0); // dentro de Salud, ionicons; sin objetos 3D
  await expect.poll(() => measurementReads, { timeout: 8000 }).toBeGreaterThan(0);
  const bmi = page.getByRole("region", { name: "Índice de masa corporal" });
  const measures = page.getByRole("region", { name: "Medidas" });
  await expect(measures).toBeVisible();
  // Al terminar de cargar, la lista deja de estar atenuada.
  await expect.poll(() => measures.locator(".hl-list").evaluate((el) => [el.getAttribute("aria-busy"), getComputedStyle(el).opacity].join("|")), { timeout: 8000 }).toBe("false|1");

  if (name === "noheight") {
    await expect(bmi.getByText("Sin tu estatura no calculamos el IMC.")).toBeVisible();
    await expect(bmi.getByText(/· OMS$/)).toHaveCount(0);
    await expect(bmi.getByText("Cómo se calcula y categorías")).toHaveCount(0);
  } else if (name === "minor") {
    await expect(bmi.getByText(/· OMS$/)).toHaveCount(0);
    await expect(bmi.getByText(/En menores de 18 años la tabla de adultos no aplica/)).toBeVisible();
  } else {
    // 77,8 kg ÷ 1,74² = 25,7 → sobrepeso; el aviso corto acompaña siempre al número.
    await expect(bmi.getByText("Sobrepeso · OMS")).toBeVisible();
    await expect(bmi.locator(".hl-figure strong")).toHaveText("25,7");
    await expect(bmi.getByText("Referencia de la OMS, no un diagnóstico.")).toBeVisible();
  }

  const rows = measures.locator("[data-measure]");
  if (name === "nomeasures") {
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toHaveAttribute("data-measure", "waist");
    await expect(rows.nth(1)).toHaveAttribute("data-measure", "hip");
    await expect(measures.getByText("La registra tu equipo en consulta").first()).toBeVisible();
    await expect(measures.locator('[data-measure="ratio"]')).toHaveCount(0);
  } else {
    // Cintura y cadera primero, el índice entre ellas y el resto; cada una con su origen.
    await expect(rows).toHaveCount(5);
    expect(await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-measure"))))
      .toEqual(["waist", "hip", "ratio", "wrist", "body_fat"]);
    await expect(rows.nth(0)).toContainText("Tu equipo");
    // 94 → 92 cm en 25 días: un solo signo, el tipográfico.
    await expect(rows.nth(0).locator(".hl-delta")).toHaveText("−2 cm en 30 días");
    await expect(rows.nth(3)).toContainText("Anotado por ti");
    // 92 ÷ 104 = 0,88 frente a 0,85 en mujeres.
    await expect(rows.nth(2)).toContainText("0,88");
    await expect(rows.nth(2)).toContainText("Por encima");
  }

  // Capturas de la vista completa, de arriba abajo.
  const handle = await title.evaluateHandle((el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const root = node.shadowRoot?.querySelector(".inner-scroll");
      if (root && root.scrollHeight > root.clientHeight + 4) return root;
      if (node.scrollHeight > node.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
    }
    return document.scrollingElement;
  });
  const total = await handle.evaluate((node) => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }));
  for (let i = 0, y = 0; y < total.scrollHeight && i < 6; i += 1, y += total.clientHeight - 120) {
    await handle.evaluate((node, top) => { node.scrollTop = top; }, y);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${name}-${i}.png` });
  }
  await handle.evaluate((node) => { node.scrollTop = 0; });

  if (name === "full") {
    // Unidades (antes en la pestaña Peso de Vitales): lb · in cambia peso y medidas, no el IMC.
    const units = page.getByRole("region", { name: "Unidades" });
    const pick = async (label) => {
      await units.locator("ion-select").click();
      await page.locator("ion-popover.select-popover").getByText(label, { exact: true }).click();
      await expect(page.locator("ion-popover.select-popover")).toHaveCount(0);
    };
    await pick("lb · in");
    await expect(page.locator(".hm2-wt-hero .hm2-wt-sr").first()).toHaveText(/^171,5 lb$/);
    await expect(measures.locator('[data-measure="waist"]')).toContainText("36,2 in");
    await expect(bmi.locator(".hl-figure")).toContainText("kg/m²");
    expect(await page.evaluate(() => Object.entries(localStorage)
      .find(([key]) => key.startsWith("wellness.vitals.units.v1."))?.[1])).toContain('"weight":"lb"');
    await page.screenshot({ path: `${out}/${name}-lb.png` });
    await pick("kg · cm");
    await expect(page.locator(".hm2-wt-hero .hm2-wt-sr").first()).toHaveText(/^77,8 kg$/);

    // Hoja del IMC: fórmula con tus números, la tabla con «Tú» y el aviso completo.
    await bmi.getByText("Cómo se calcula y categorías").click();
    const sheet = page.locator("ion-modal.hl-sheet");
    await expect(sheet.getByText("Categorías de la OMS (adultos)")).toBeVisible();
    await expect(sheet.locator('[aria-current="true"]')).toContainText("Sobrepeso");
    await expect(sheet.locator('[aria-current="true"]')).toContainText("Tú");
    await expect(sheet.getByText(/^77,8 kg ÷ \(1,74 m\)² = 25,7$/)).toBeVisible();
    await expect(sheet.getByText(/Es una referencia, no un diagnóstico/)).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}-sheet.png` });
    await sheet.getByRole("button", { name: "Cerrar" }).click();
    await expect(sheet).toBeHidden();

    // Vitales: sin pestaña Peso; su enlace vuelve a Salud.
    await page.getByRole("region", { name: "También es tu salud" }).getByText("Signos vitales").click();
    await expect(page.getByRole("heading", { level: 1, name: "Signos vitales" })).toBeVisible({ timeout: 8000 });
    await expect(page.getByRole("tab", { name: "Peso" })).toHaveCount(0);
    await page.getByRole("button", { name: "Peso: está en Salud" }).click();
    await expect(title).toBeVisible({ timeout: 8000 });

    // Progreso.
    await page.getByRole("region", { name: "También es tu salud" }).getByText("Progreso del año").click();
    await expect(page.getByRole("heading", { name: "Año 365", exact: true })).toBeVisible({ timeout: 8000 });
  }
  if (writes.length) throw new Error("Health must not write measurements: " + writes.join(", "));
  console.log(`wellness-health ${name} OK (${width}x${height})`);
  await context.close();
}
await browser.close();
