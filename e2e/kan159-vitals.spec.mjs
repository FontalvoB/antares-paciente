import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "playwright/test";
import { SENSITIVE_CONSENT_VERSION } from "./consent-version.mjs";

const liveUrl = process.env.COP_KAN159_API_URL && new URL(process.env.COP_KAN159_API_URL);
const liveSecret = process.env.COP_KAN159_JWT;
if (liveUrl && (!["127.0.0.1", "localhost", "[::1]"].includes(liveUrl.hostname) || !liveSecret))
  throw new Error("KAN-159 requiere una API local y su secreto JWT desechable.");

const owner = "11111111-1111-4111-8111-111111111111";
const otherOwner = "22222222-2222-4222-8222-222222222222";
const trendOwner = "16100000-0000-4000-8000-000000000001";
const emptyTrendOwner = "16100000-0000-4000-8000-000000000002";
const fixedTime = "2026-11-27T13:00:00.000Z";
const legacyTime = "2026-11-26T20:13:04.000Z";
const legacyWeight = {
  id: "33333333-3333-4333-8333-333333333333",
  metricCode: "weight", metricName: "Peso", value: 83.25, unitCode: "kg", unitSymbol: "kg",
  observedAt: legacyTime, source: "patient", sourceChannel: "app_manual",
  reportedBy: "patient", status: "confirmed",
};

function patientToken(id) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    sub: id, iss: "kan159-local", aud: "app", exp: 4_000_000_000,
  })).toString("base64url");
  const signature = liveUrl ? createHmac("sha256", liveSecret).update(header + "." + payload).digest("base64url") : "x";
  return header + "." + payload + "." + signature;
}

// Solo sesión y contratos externos sintéticos. El historial de cuenta pasa a la API local.
async function prepare(context, baseURL, {
  id = owner, existing = [], dropFirstSave = false, trendLanguage,
} = {}) {
  const token = patientToken(id);
  await context.addInitScript(({ id, trendLanguage, consentVersion }) => {
    localStorage.setItem("antares_lang", trendLanguage ?? "es");
    if (!trendLanguage) return;
    const at = new Date().toISOString();
    localStorage.setItem(`copp.wellness-privacy.audit.v1.${at}.00000000.e2e`, JSON.stringify({
      action: "accepted", actor: id, scope: "sensitive-data", version: consentVersion, acceptedAt: at, at,
    }));
  }, { id, trendLanguage, consentVersion: SENSITIVE_CONSENT_VERSION });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    const reply = (json) => route.fulfill({ json });
    if (liveUrl && ["/api/v1/me/measurements", "/api/v1/me/vitals"].includes(url.pathname)) {
      const headers = trendLanguage ? request.headers() : { ...request.headers(), authorization: "Bearer " + token };
      const response = await route.fetch({
        url: new URL(url.pathname + url.search, liveUrl).href,
        headers,
        maxRedirects: 0,
      });
      if (dropFirstSave && url.pathname.endsWith("/vitals") && request.method() === "PUT") {
        dropFirstSave = false;
        expect(response.status()).toBe(204);
        return route.abort();
      }
      return route.fulfill({ response });
    }
    switch (url.pathname) {
      case "/api/auth/refresh":
        return reply({ accessToken: token, expiresIn: 86400 });
      case "/api/auth/me":
        return reply({ id, firstName: "Paciente", lastName: "QA", roles: ["Patient"], permissions: [] });
      case "/api/v1/me/patient-profile":
        return reply({ patientId: id, firstName: "Paciente", lastName: "QA", documentNumber: "SYNTHETIC" });
      case "/api/v1/me/context":
      case "/api/v1/telemedicine/me":
        return reply({ patient: { id, organizationId: id }, clinics: [] });
      case "/api/v1/appointments/mine":
        return reply({ items: [], total: 0, page: 1, pageSize: 100, totalPages: 0 });
      case "/api/v1/telemedicine/requests/mine":
        return reply([]);
      case "/api/v1/me/measurements": {
        if (request.method() !== "GET") return route.fulfill({ status: 405, json: {} });
        const codes = url.searchParams.get("codes")?.split(",");
        const items = existing.filter((row) => !codes?.length || codes.includes(row.metricCode));
        return reply({ items, nextCursor: null, hasNextPage: false });
      }
      default:
        if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 404, json: {} });
        return route.continue();
    }
  });
}

async function openVitals(page) {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Secciones", exact: true })
    .getByRole("button", { name: "Perfil", exact: true }).click();
  const card = page.getByRole("region", { name: "Mi plan", exact: true })
    .getByText("Signos vitales", { exact: true });
  // La entrada animada de Perfil devuelve el scroll arriba: se espera a que termine y
  // se aleja la tarjeta de Vita, que flota abajo.
  const profile = page.locator(".pf-screen");
  await expect(page.locator(".router-page").filter({ has: profile })).toHaveCSS("transform", "none");
  await expect(profile).toHaveCSS("transform", "none");
  await expect.poll(() => card.evaluate(async (el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise(resolve => setTimeout(resolve, 150));
    const { top, bottom } = el.getBoundingClientRect();
    return Math.abs((top + bottom) / 2 - innerHeight / 2) / innerHeight;
  })).toBeLessThan(0.2);
  await card.click();
  const heading = page.getByRole("heading", { name: "Signos vitales", exact: true });
  const consent = page.getByRole("checkbox", { name: /Acepto el uso de mis datos sensibles/ });
  await expect(heading.or(consent)).toBeVisible();
  if (await consent.isVisible()) {
    await consent.click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
  }
  await expect(heading).toBeVisible();
}

const metrics = (page) => page.getByRole("region", { name: "Mediciones", exact: true });
const history = (page) => page.getByRole("region", { name: "Historial", exact: true });
const reading = (page, value) => history(page).getByText(value, { exact: true }).locator("xpath=..");
const input = (page) => page.locator('ion-input[name="vital-value"] input');
const metric = (page, name) => metrics(page).getByRole("tab", { name: new RegExp("^" + name) });
const save = (page) => page.getByRole("button", { name: "Guardar medición", exact: true }).click();

async function openCapture(page) {
  if (await input(page).isVisible()) return;
  await history(page).getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(input(page)).toBeVisible();
}

async function chooseSource(page, source) {
  await page.locator(".wv-form ion-select").click();
  await page.getByRole("radio", { name: source, exact: true }).click();
  await expect(page.getByRole("radio", { name: source, exact: true })).toBeHidden();
}

async function writeNote(page, note) {
  await openCapture(page);
  await page.locator('ion-input[name="vital-note"] input').fill(note);
}

async function enter(page, value, { diastolic, source } = {}) {
  await openCapture(page);
  if (source && source !== "Manual") await chooseSource(page, source);
  await input(page).fill(value);
  if (diastolic) await page.locator('ion-input[name="vital-diastolic"] input').fill(diastolic);
  await save(page);
}

async function selectUnit(page, unit) {
  await history(page).locator("ion-select").click();
  const option = page.getByRole("radio", { name: unit, exact: true });
  await option.click();
  await expect(option).toBeHidden();
}

test.describe("KAN-159 · regresión de la UI actual", { tag: "@regression" }, () => {
  test.beforeEach(async ({ page, context, baseURL }) => {
    await prepare(context, baseURL);
    await page.clock.setFixedTime(new Date("2026-11-27T04:50:00.000Z"));
    await openVitals(page);
    await page.clock.setFixedTime(new Date(fixedTime));
  });

  test("registra los ocho tipos con unidades canónicas y vuelve a leerlos al recargar", async ({ page }) => {
    const cases = [
      { name: "Frecuencia cardíaca", value: "72", display: "72 lpm" },
      { name: "Presión arterial", value: "119", diastolic: "79", display: "119/79 mmHg" },
      { name: "Saturación de oxígeno", value: "98", display: "98 %" },
      { name: "Pasos", value: "432", display: "432 pasos" },
      { name: "Sueño", value: "7,25", display: "7,25 h" },
      { name: "Peso", value: "72", display: "72 kg" },
      { name: "Temperatura", value: "37", display: "37 °C" },
      { name: "Glucosa", value: "91", display: "91 mg/dL" },
    ];

    await expect(metrics(page).getByRole("tab")).toHaveCount(cases.length);
    for (const { name, value, diastolic, display } of cases) {
      await metric(page, name).click();
      await enter(page, value, { diastolic });
      await expect(reading(page, display).getByText("Manual", { exact: true })).toBeVisible();
      await expect(reading(page, display).locator("time")).toHaveAttribute("datetime", fixedTime);
    }
    await openVitals(page);
    for (const { name, display } of cases) {
      await metric(page, name).click();
      await expect(reading(page, display)).toBeVisible();
    }
  });

  test("conserva la última lectura del día y las revisiones con su origen y hora", async ({ page }) => {
    const observations = [
      { value: "72", source: "Manual", at: fixedTime },
      { value: "78", source: "Reloj", at: "2026-11-27T13:15:00.000Z" },
      { value: "75", source: "Apple", at: "2026-11-27T13:10:00.000Z" },
    ];
    for (const { value, source, at } of observations) {
      await page.clock.setFixedTime(new Date(at));
      await enter(page, value, { source });
      await expect(reading(page, value + " lpm").locator("time")).toHaveAttribute("datetime", at);
      await openVitals(page);
    }
    await expect(history(page).locator(".wv-day")).toHaveCount(1);
    await expect(history(page).locator(".wv-previous li")).toHaveCount(2);
    await expect(page.locator(".wv-now")).toContainText("78 lpm");
    await expect(history(page).locator(".wv-day > .wv-reading")).toContainText("Reloj");
    await expect(page.getByRole("button", { name: "Frecuencia cardíaca: 78 lpm, Hoy", exact: true })).toBeVisible();
    await expect(history(page).locator("time")).toHaveCount(3);
    for (const { value, source, at } of observations) {
      const row = reading(page, value + " lpm");
      await expect(row.getByText(source, { exact: true })).toBeVisible();
      await expect(row.locator("time")).toHaveAttribute("datetime", at);
    }
  });

  test("cambiar kg/lb y °C/°F no altera las lecturas ni crea revisiones", async ({ page }) => {
    const cases = [
      { name: "Peso", value: "72", canonical: "72 kg", display: "158,73 lb", from: "kg", to: "lb" },
      { name: "Temperatura", value: "37", canonical: "37 °C", display: "98,6 °F", from: "°C", to: "°F" },
    ];
    for (const { name, value, canonical, display, from, to } of cases) {
      await metric(page, name).click();
      await enter(page, value);
      await expect(reading(page, canonical)).toBeVisible();
      await selectUnit(page, to);
      await expect(reading(page, display)).toBeVisible();
      await openVitals(page);
      await metric(page, name).click();
      await expect(reading(page, display)).toBeVisible();
      await selectUnit(page, from);
      await expect(reading(page, canonical).locator("time")).toHaveAttribute("datetime", fixedTime);
      await expect(history(page).locator("time")).toHaveCount(1);
    }
  });

  test("separa las lecturas de dos días locales aunque tengan la misma fecha UTC", async ({ page }) => {
    for (const [value, at] of [
      ["71", "2026-11-27T04:59:00.000Z"],
      ["74", "2026-11-27T05:01:00.000Z"],
    ]) {
      await page.clock.setFixedTime(new Date(at));
      await enter(page, value);
      await expect(reading(page, value + " lpm").locator("time")).toHaveAttribute("datetime", at);
      await expect(page.locator("ion-modal.wv-sheet")).toBeHidden();
    }
    await openVitals(page);
    await expect(history(page).locator(".wv-day")).toHaveCount(2);
    await expect(history(page).getByRole("heading", { name: "Cambios del día" })).toHaveCount(0);
    await expect(reading(page, "71 lpm").locator("time")).toContainText("Ayer, 23:59");
    await expect(reading(page, "74 lpm").locator("time")).toContainText("Hoy, 00:01");
  });
});

test.describe("KAN-159 · aceptación de vitales de cuenta", { tag: "@acceptance" }, () => {
  test.skip(!liveUrl, "Requiere PostgreSQL y la API local.");
  test("recupera la lectura recién guardada en una sesión nueva de la misma cuenta", async ({
    page, context, browser, baseURL,
  }) => {
    await prepare(context, baseURL);
    await page.clock.setFixedTime(new Date(fixedTime));
    await openVitals(page);
    const note = "QA aceptación " + randomUUID();
    const recorded = target => liveUrl
      ? history(target).locator(".wv-reading").filter({ hasText: note })
      : reading(target, "77 lpm");
    if (liveUrl) await writeNote(page, note);
    await enter(page, "77");
    await expect(recorded(page)).toContainText("77 lpm");

    // Control negativo que sí debe pasar: una cuenta distinta no ve el valor.
    for (const id of [otherOwner, owner]) {
      const clean = await browser.newContext({ baseURL, locale: "es-CO", timezoneId: "America/Bogota",
        viewport: { width: 390, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce" });
      try {
        await prepare(clean, baseURL, { id });
        const second = await clean.newPage();
        await second.clock.setFixedTime(new Date(fixedTime));
        await openVitals(second);
        if (id === otherOwner) {
          await expect(history(second).getByText("Aún no hay registros")).toBeVisible();
          await expect(recorded(second)).toHaveCount(0);
        } else {
          await expect(recorded(second),
            "El valor guardado debe reaparecer sin reutilizar el almacenamiento del primer navegador").toContainText("77 lpm");
        }
      } finally {
        await clean.close();
      }
    }
  });

  test("muestra una medición clínica existente con su valor, origen y fecha originales", async ({
    page, context, baseURL,
  }) => {
    await prepare(context, baseURL, { existing: [legacyWeight] });
    await page.clock.setFixedTime(new Date(fixedTime));
    await openVitals(page);
    // Verifica que el dato existe en el fixture del endpoint antes de juzgar la UI.
    const payload = await page.evaluate(async () =>
      (await fetch("/api/v1/me/measurements?codes=weight")).json());
    const normalized = payload.items.map(row => ({ ...row, observedAt: new Date(row.observedAt).toISOString() }));
    expect(normalized).toEqual(expect.arrayContaining([expect.objectContaining(legacyWeight)]));
    await metric(page, "Peso").click();
    const row = reading(page, "83,25 kg");
    await expect(row, "El historial de vitales debe incluir la medición clínica existente").toBeVisible();
    await expect(row.getByText("Manual", { exact: true })).toBeVisible();
    await expect(row.locator("time")).toHaveAttribute("datetime", legacyTime);
  });
});

test("inicia sesión por Gateway/Auth y registra, convierte y recupera una medición", {
  tag: "@browser",
}, async ({ page, context, baseURL }) => {
  const email = process.env.COP_KAN159_BROWSER_EMAIL;
  const password = process.env.COP_KAN159_BROWSER_PASSWORD;
  test.skip(!email || !password, "Requiere las credenciales del paciente local desechable.");
  await context.addInitScript(() => localStorage.setItem("antares_lang", "es"));
  await context.route("**/*", route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await page.goto("/");
  const login = page.locator("form.auth-form");
  await login.locator("ion-input input").first().fill(email);
  await login.locator("#login-password input").fill(password);
  const signedIn = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/auth/login" && response.request().method() === "POST");
  await login.getByRole("button", { name: "Ingresar", exact: true }).click();
  expect((await signedIn).status()).toBe(200);

  await openVitals(page);
  await metric(page, "Peso").click();
  await expect(reading(page, "83,25 kg").getByText("Manual", { exact: true })).toBeVisible();
  await expect(reading(page, "83,25 kg").locator("time")).toHaveAttribute("datetime", legacyTime);

  await metric(page, "Presión arterial").click();
  await openCapture(page);
  await input(page).fill("70");
  await page.locator('ion-input[name="vital-diastolic"] input').fill("85");
  await save(page);
  await expect(page.getByRole("alert").getByText(/La sistólica debe ser mayor/)).toBeVisible();
  await page.locator("ion-modal.wv-sheet").getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(page.locator("ion-modal.wv-sheet")).toBeHidden();

  await metric(page, "Peso").click();
  const note = "QA navegador " + Date.now();
  await writeNote(page, note);
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1/me/vitals" && response.request().method() === "PUT");
  await enter(page, "84,25");
  expect((await saved).status()).toBe(204);
  const row = history(page).locator(".wv-reading").filter({ hasText: note });
  await expect(row).toContainText("84,25 kg");
  await selectUnit(page, "lb");
  await expect(row).toContainText("185,74 lb");
  await openVitals(page);
  await metric(page, "Peso").click();
  await expect(row).toContainText("185,74 lb");
  await selectUnit(page, "kg");
  await expect(row).toContainText("84,25 kg");
  await history(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("vitals-browser.png"), animations: "disabled" });
});

test("recupera el guardado de cuenta cuando se pierde la respuesta sin duplicar la revisión", {
  tag: "@acceptance",
}, async ({ page, context, baseURL }) => {
  test.skip(!liveUrl, "Requiere PostgreSQL y la API local.");
  await prepare(context, baseURL, { dropFirstSave: true });
  await page.clock.setFixedTime(new Date(fixedTime));
  await openVitals(page);
  const note = "Reintento QA " + randomUUID();
  await writeNote(page, note);
  await enter(page, "76");
  await expect(page.getByRole("alert").getByText("No se pudo guardar la medición. Inténtalo de nuevo.")).toBeVisible();
  await save(page);
  const entries = history(page).locator(".wv-reading").filter({ hasText: note });
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("76 lpm");
  await openVitals(page);
  await expect(entries).toHaveCount(1);
});

test("importa un registro histórico del dispositivo con la fuente y la hora intactas", {
  tag: "@acceptance",
}, async ({ page, context, baseURL }) => {
  test.skip(!liveUrl, "Requiere PostgreSQL y la API local.");
  await prepare(context, baseURL);
  await page.clock.setFixedTime(new Date(fixedTime));
  const key = "wellness.vitals.v1." + owner;
  await page.addInitScript(({ key, legacyTime }) => {
    const snapshot = JSON.stringify({ temperature: { "2026-11-26": {
      value: 36.85, source: "apple", measuredAt: legacyTime, timezoneOffset: 300,
      date: "2026-11-26", previous: [],
    } } });
    if (!sessionStorage.getItem("qa.seeded")) {
      localStorage.setItem(key, snapshot);
      sessionStorage.setItem("qa.seeded", "true");
    }
  }, { key, legacyTime });
  await openVitals(page);
  await metric(page, "Temperatura").click();
  const row = reading(page, "36,85 °C");
  await expect(row.getByText("Apple", { exact: true })).toBeVisible();
  await expect(row.locator("time")).toHaveAttribute("datetime", legacyTime);
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
  await openVitals(page);
  await metric(page, "Temperatura").click();
  await expect(row).toHaveCount(1);
});

test.describe("KAN-159 · calendario del perfil", { tag: "@acceptance" }, () => {
  test.use({ timezoneId: "Pacific/Honolulu" });

  test("muestra la lectura en el día del perfil aunque el dispositivo siga en el día anterior", async ({
    page, context, baseURL,
  }) => {
    test.skip(!liveUrl, "Requiere PostgreSQL y la API local.");
    await prepare(context, baseURL);
    const at = "2026-11-27T06:00:00.000Z";
    await page.clock.setFixedTime(new Date(at)); // 01:00 Bogotá, 20:00 del día anterior en Honolulu.
    await openVitals(page);
    const note = "Fecha del perfil " + randomUUID();
    await writeNote(page, note);
    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith("/me/vitals") && response.request().method() === "PUT");
    await enter(page, "79");
    expect((await saved).status()).toBe(204);
    const row = history(page).locator(".wv-reading").filter({ hasText: note });
    await expect(row).toContainText("79 lpm");
    await expect(row.locator("time")).toHaveAttribute("datetime", at);
    await expect(row.locator("time")).toContainText("Hoy");
  });
});

const trendCopy = {
  es: {
    nav: "Secciones", profile: "Perfil", plan: "Mi plan", vitals: "Signos vitales",
    metrics: "Mediciones", history: "Historial", days: n => `${n} días`,
    watch: "Reloj", revisions: "Cambios del día",
    empty: "Aún no hay registros",
    few: "Faltan datos para mostrar una tendencia.", about: "Qué muestra la gráfica",
    unavailable: "Tendencia no disponible.",
    disclaimer: "La gráfica muestra tus registros. No es un diagnóstico ni una alerta médica.",
    category: /Tendencia:|Mejorando|Empeorando|Manteniéndose/i,
  },
  en: {
    nav: "Sections", profile: "Profile", plan: "My plan", vitals: "Vital signs",
    metrics: "Measurements", history: "History", days: n => `${n} days`,
    watch: "Watch", revisions: "Changes that day",
    empty: "No records yet",
    few: "Not enough data to show a trend.", about: "What the chart shows",
    unavailable: "Trend unavailable.",
    disclaimer: "The chart shows your recorded values. It does not provide a diagnosis or medical alert.",
    category: /Trend:|Improving|Worsening|Steady/i,
  },
};

// Valores sintéticos para comprobar transporte y presentación. No son criterios de tendencia.
const trendMetrics = [
  { metric: "heartRate", es: "Frecuencia cardíaca", en: "Heart rate", value: 72 },
  { metric: "bloodPressure", es: "Presión arterial", en: "Blood pressure", value: 119, diastolic: 79 },
  { metric: "oxygen", es: "Saturación de oxígeno (SpO₂)", en: "Oxygen saturation (SpO₂)", value: 97 },
  { metric: "steps", es: "Pasos", en: "Steps", value: 432 },
  { metric: "sleep", es: "Sueño", en: "Sleep", value: 7 },
  { metric: "weight", es: "Peso", en: "Weight", value: 72 },
  { metric: "temperature", es: "Temperatura", en: "Temperature", value: 37 },
  { metric: "glucose", es: "Glucosa", en: "Glucose", value: 91 },
];

async function seedTrendReadings(request) {
  const endpoint = new URL("/api/v1/me/vitals", liveUrl).href;
  const options = { headers: { authorization: "Bearer " + patientToken(trendOwner) }, maxRedirects: 0 };
  const response = await request.get(endpoint, options);
  expect(response.status(), "La API debe reconocer al paciente sintético de KAN-161").toBe(200);
  const { today } = await response.json();
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // Los rangos de historial contienen 1, 2 y 3 días respectivamente. La
  // revisión del día más reciente no debe contarse como un día adicional.
  const dates = [1, 14, 45].map(daysAgo =>
    new Date(Date.parse(today + "T12:00:00Z") - daysAgo * 86400000).toISOString());
  const revision = dates[0].replace("T12:", "T11:");
  for (const [index, { metric, value, diastolic }] of trendMetrics.entries()) {
    for (const [entry, observedAt] of [...dates, revision].entries()) {
      const dayKey = observedAt.slice(0, 10).replaceAll("-", "");
      const id = `16100000-0000-4000-8000-${dayKey}${index}${entry}00`;
      const saved = await request.put(endpoint, { ...options, data: {
        id, metric, value, diastolic, observedAt, source: entry === 0 ? "watch" : "manual",
      } });
      expect(saved.status(), `Captura ${metric} de ${observedAt}`).toBe(204);
    }
  }
  return dates;
}

async function openAccountHistory(page, copy) {
  await page.goto("/");
  await page.getByRole("navigation", { name: copy.nav, exact: true })
    .getByRole("button", { name: copy.profile, exact: true }).click();
  await expect(page.getByRole("heading", { name: copy.profile, exact: true, level: 1 })).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "GET" &&
      new URL(response.url()).pathname === "/api/v1/me/vitals"),
    page.getByRole("region", { name: copy.plan, exact: true })
      .getByText(copy.vitals, { exact: true }).click(),
  ]);
  expect(response.status()).toBe(200);
  expect(await response.request().headerValue("authorization")).toMatch(/^Bearer /);
  // La tarjeta de Perfil también se llama Signos vitales, como encabezado h3.
  await expect(page.getByRole("heading", { name: copy.vitals, exact: true, level: 1 })).toBeVisible();
  return page.getByRole("region", { name: copy.history, exact: true });
}

test.describe("KAN-161 · guarda con lecturas de cuenta", { tag: "@trend-guard" }, () => {
  test.skip(!liveUrl, "Requiere PostgreSQL y la API local con el fixture de KAN-161.");
  for (const [lang, copy] of Object.entries(trendCopy)) {
    test(`${lang}: mantiene los estados de historial sin clasificar las ocho mediciones`, async ({
      page, context, baseURL, request,
    }) => {
      const dates = await seedTrendReadings(request);
      await prepare(context, baseURL, { id: trendOwner, trendLanguage: lang });
      const chart = await openAccountHistory(page, copy);
      const cards = page.getByRole("region", { name: copy.metrics, exact: true });
      const rows = chart.locator(".wv-days > li");
      const status = chart.getByRole("status");
      await expect(cards.getByRole("tab")).toHaveCount(trendMetrics.length);

      for (const entry of trendMetrics) {
        await test.step(entry.metric, async () => {
          await cards.getByRole("tab", { name: entry[lang] }).click();
          for (const [index, days] of [7, 30, 90].entries()) {
            await chart.getByText(copy.days(days), { exact: true }).click();
            await expect(rows).toHaveCount(index + 1);
            await expect(rows.nth(index).locator("time").first()).toHaveAttribute("datetime", dates[index]);
            await expect(rows.first()).toContainText(copy.watch);
            await expect(rows.first().getByRole("heading", { name: copy.revisions })).toBeVisible();
            await expect(rows.first().locator(".wv-previous time")).toHaveAttribute(
              "datetime", dates[0].replace("T12:", "T11:"),
            );
            await expect(chart.getByRole("img")).toBeVisible();
            await expect(chart.getByText(copy.category)).toHaveCount(0);
            if (index < 2) {
              await expect(status).toHaveText(copy.few);
            } else {
              await expect(status).toContainText(copy.unavailable);
              await chart.getByRole("button", { name: copy.about, exact: true }).click();
              await expect(chart.getByText(copy.disclaimer)).toBeVisible();
            }
          }
        });
      }
    });

    test(`${lang}: un titular sin lecturas no ve gráfica ni tendencia`, async ({ page, context, baseURL }) => {
      await prepare(context, baseURL, { id: emptyTrendOwner, trendLanguage: lang });
      const chart = await openAccountHistory(page, copy);
      await expect(chart.getByText(copy.empty, { exact: true })).toBeVisible();
      await expect(chart.getByRole("img")).toHaveCount(0);
      await expect(chart.getByRole("status")).toHaveCount(0);
      await expect(chart.getByText(copy.category)).toHaveCount(0);
    });
  }
});

test("guarda los ocho tipos en la API real y conserva los metadatos de captura", {
  tag: "@contract",
}, async ({ page, context, baseURL }) => {
  test.skip(!liveUrl, "Requiere PostgreSQL y la API local.");
  await prepare(context, baseURL);
  await page.clock.setFixedTime(new Date(fixedTime));
  await openVitals(page);
  const values = [
    { name: "Frecuencia cardíaca", value: "70", expected: "70 lpm", source: "Reloj", device: "H59 QA" },
    { name: "Presión arterial", value: "117", diastolic: "78", expected: "117/78 mmHg" },
    { name: "Saturación de oxígeno", value: "97", expected: "97 %" },
    { name: "Pasos", value: "620", expected: "620 pasos" },
    { name: "Sueño", value: "7,25", expected: "7,25 h" },
    { name: "Peso", value: "78", expected: "78 kg" },
    { name: "Temperatura", value: "36,9", expected: "36,9 °C" },
    { name: "Glucosa", value: "90", expected: "90 mg/dL" },
  ];
  for (const { name, value, diastolic, expected, source, device } of values) {
    await metric(page, name).click();
    if (source) {
      await openCapture(page);
      await chooseSource(page, source);
    }
    if (device) await page.locator('ion-input[name="vital-device"] input').fill(device);
    const note = "Contrato QA " + randomUUID();
    await writeNote(page, note);
    const response = page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/me/vitals")
      && r.request().method() === "PUT");
    await enter(page, value, { diastolic });
    expect((await response).status()).toBe(204);
    const row = history(page).locator(".wv-reading").filter({ hasText: note });
    await expect(row).toContainText(expected);
    await expect(row).toContainText(source ?? "Manual");
    await expect(row.locator("time")).toHaveAttribute("datetime", fixedTime);
    if (device) await expect(row).toContainText(device);
  }
});
