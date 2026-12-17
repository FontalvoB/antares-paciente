import { expect, test } from "playwright/test";
import { SENSITIVE_CONSENT_VERSION } from "./consent-version.mjs";

const now = new Date("2026-11-27T17:00:00Z");
const patientId = "11111111-1111-4111-8111-111111111111";
const token =
  "x." +
  Buffer.from(
    JSON.stringify({
      sub: patientId,
      exp: Math.floor(now.getTime() / 1000) + 86400,
    }),
  ).toString("base64url") +
  ".x";

const labels = {
  es: {
    nav: "Secciones",
    profile: "Perfil",
    vitals: "Signos vitales",
    history: "Historial",
    few: "Faltan datos para mostrar una tendencia.",
    about: "Qué muestra la gráfica",
    unavailable: "Tendencia no disponible.",
    empty: "Aún no hay registros",
    all: "Ver todos",
    records: "Frecuencia cardíaca",
    close: "Cerrar",
    disclaimer:
      "La gráfica muestra tus registros. No es un diagnóstico ni una alerta médica.",
    revisions: "Cambios del día",
    watch: "Reloj",
    days: (count) => `${count} días`,
    classification: /Tendencia:|Mejorando|Empeorando|Manteniéndose/,
  },
  en: {
    nav: "Sections",
    profile: "Profile",
    vitals: "Vital signs",
    history: "History",
    few: "Not enough data to show a trend.",
    about: "What the chart shows",
    unavailable: "Trend unavailable.",
    empty: "No records yet",
    all: "View all",
    records: "Heart rate",
    close: "Close",
    disclaimer:
      "The chart shows your recorded values. It does not provide a diagnosis or medical alert.",
    revisions: "Changes that day",
    watch: "Watch",
    days: (count) => `${count} days`,
    classification: /Trend:|Improving|Worsening|Steady/,
  },
};

async function openHistory(page, lang, withReadings) {
  const copy = labels[lang];
  await page.clock.setFixedTime(now);
  await page.addInitScript(
    ({ patientId, lang, token, withReadings, consentVersion }) => {
      localStorage.setItem("antares_lang", lang);
      localStorage.setItem("copp_access_token", token);
      const at = new Date().toISOString();
      localStorage.setItem(
        "copp.ai-disclosure." + patientId,
        JSON.stringify({
          version: "2026-11-21-health",
          acceptedAt: at,
        }),
      );
      localStorage.setItem(
        `copp.wellness-privacy.audit.v1.${at}.00000000.e2e`,
        JSON.stringify({
          action: "accepted",
          actor: patientId,
          scope: "sensitive-data",
          version: consentVersion,
          acceptedAt: at,
          at,
        }),
      );
      localStorage.setItem(
        "wellness.plan.v1",
        JSON.stringify({
          name: "QA",
          goal: "bajar",
          startDate: "2026-11-01",
          createdAt: new Date().toISOString(),
          totalDays: 365,
          kcal: 1660,
          proteinG: 115,
          carbsG: 201,
          fatG: 44,
          waterMl: 2500,
        }),
      );
      if (withReadings) {
        const readings = [
          ["2026-08-29", 65, "manual"], // fuera del historial de 90 días
          ["2026-09-12", 68, "manual"],
          ["2026-11-10", 72, "apple"],
          ["2026-11-24", 90, "manual"],
          ["2026-11-27", 91, "watch"],
        ].map(([date, value, source]) => [
          date,
          {
            date,
            value,
            source,
            measuredAt: date + "T12:00:00Z",
            timezoneOffset: 300,
            // Dos lecturas del mismo día no cuentan como dos días en el historial.
            previous:
              date === "2026-11-27"
                ? [
                    {
                      value: 92,
                      source: "manual",
                      measuredAt: date + "T10:00:00Z",
                      timezoneOffset: 300,
                    },
                  ]
                : [],
          },
        ]);
        localStorage.setItem(
          "wellness.vitals.v1." + patientId,
          JSON.stringify({
            heartRate: Object.fromEntries(readings),
          }),
        );
      }
    },
    { patientId, lang, token, withReadings, consentVersion: SENSITIVE_CONSENT_VERSION },
  );
  await page.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url());
    const reply = (json) => route.fulfill({ json });
    if (pathname === "/api/auth/refresh")
      return reply({ accessToken: token, expiresIn: 86400 });
    if (pathname === "/api/auth/paid-activation/demo/app/status")
      return reply({ hasPaidJourney: false });
    if (pathname === "/api/auth/me")
      return reply({
        id: patientId,
        firstName: "QA",
        roles: ["Patient"],
        permissions: [],
      });
    if (pathname === "/api/v1/me/patient-profile")
      return reply({ patientId, firstName: "QA", documentNumber: "QA" });
    if (pathname === "/api/v1/me/context")
      return reply({
        patient: { id: patientId, organizationId: patientId },
        clinics: [],
      });
    if (pathname === "/api/v1/me/legal-consents")
      return reply({ locale: lang, scopes: [] });
    if (pathname.startsWith("/api/v1/people/me/"))
      return route.fulfill({ status: 404 });
    if (pathname.endsWith("/messages"))
      return reply({ messages: [], messageCount: 0, lastMessage: null });
    return reply({});
  });

  await page.goto("/");
  // Inicio (AWA-210) abre Perfil desde la barra inferior, no desde un menú.
  const profileItem = page
    .getByRole("navigation", { name: copy.nav, exact: true })
    .getByRole("button", { name: copy.profile, exact: true });
  await expect(profileItem).toBeVisible({ timeout: 15000 });
  await profileItem.click();
  // La entrada de Perfil transforma tanto la página como la pantalla. En WebKit
  // el scroll puede volver atrás si se centra la tarjeta durante esa transición.
  const profile = page.locator(".pf-screen");
  await expect(page.locator(".router-page").filter({ has: profile })).toHaveCSS(
    "transform",
    "none",
  );
  await expect(profile).toHaveCSS("transform", "none");

  // Verificamos el botón real lejos del dock y del orbe antes del clic.
  const vitalsRow = page.getByRole("button", { name: copy.vitals, exact: true });
  await expect.poll(() => vitalsRow.evaluate(async (el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = el.getBoundingClientRect();
    return Math.abs((rect.top + rect.bottom) / 2 - innerHeight / 2) / innerHeight;
  })).toBeLessThan(0.2);
  await vitalsRow.click();
  await expect(
    page.getByRole("heading", { name: copy.vitals, exact: true }),
  ).toBeVisible();
  return page.getByRole("region", { name: copy.history, exact: true });
}

for (const [lang, copy] of Object.entries(labels)) {
  test.describe(`KAN-161 (${lang})`, () => {
    test("conserva el historial sin clasificar tendencias no aprobadas", async ({
      page,
    }) => {
      const history = await openHistory(page, lang, true);
      const rows = history.locator(".wv-days > li");
      const selectDays = (days) =>
        history.getByText(copy.days(days), { exact: true }).click();

      // Primero reproduce la regresión anterior con tres días de datos.
      await selectDays(30);
      await expect(rows).toHaveCount(3);
      await expect(history.getByText(copy.classification)).toHaveCount(0);
      await expect(history.getByRole("status")).toContainText(copy.unavailable);
      const disclaimer = history.getByText(copy.disclaimer, { exact: true });
      await expect(disclaimer).toBeHidden();
      await history.getByRole("button", { name: copy.about, exact: true }).click();
      await expect(disclaimer).toBeVisible();
      await expect(history.getByRole("img")).toBeVisible();
      await expect(rows.first()).toContainText(copy.watch);
      await expect(
        rows.first().getByRole("heading", { name: copy.revisions }),
      ).toBeVisible();

      // Los recientes son tres; «Ver todos» conserva el resto, también lo que
      // queda fuera de los 90 días.
      await selectDays(90);
      await expect(rows).toHaveCount(3);
      await expect(history.getByRole("img")).toHaveAttribute("aria-label", /68.*91/);
      await history.getByText(copy.all, { exact: true }).click();
      const sheet = page.locator("ion-modal.wv-records-sheet");
      await expect(sheet.locator(".wv-days > li")).toHaveCount(5);
      await expect(sheet.locator(".wv-days > li").first()).toContainText(copy.watch);
      await sheet.getByRole("button", { name: copy.close, exact: true }).click();
      await expect(sheet).toBeHidden();
      await expect(history.getByRole("status")).toContainText(copy.unavailable);
      await expect(history.getByText(copy.classification)).toHaveCount(0);

      await selectDays(7);
      await expect(rows).toHaveCount(2);
      await expect(history.getByRole("status")).toHaveText(copy.few);
      await expect(history.getByText(copy.classification)).toHaveCount(0);
      await expect(history.getByRole("img")).toBeVisible();
    });

    test("muestra el historial vacío sin una tendencia ni una gráfica", async ({
      page,
    }) => {
      const history = await openHistory(page, lang, false);
      await expect(
        history.getByText(copy.empty, { exact: true }),
      ).toBeVisible();
      await expect(history.getByRole("status")).toHaveCount(0);
      await expect(history.getByRole("img")).toHaveCount(0);
      await expect(history.getByText(copy.classification)).toHaveCount(0);
    });
  });
}

/** WKWebView conserva el alto del documento y reduce solo el viewport visual. */
async function keyboard(page, height) {
  await page.evaluate((height) => {
    Object.defineProperty(window.visualViewport, "height", {
      configurable: true,
      value: innerHeight - height,
    });
    window.visualViewport.dispatchEvent(new Event("resize"));
  }, height);
}

for (const [width, height, keys] of [[375, 812, 336], [375, 667, 260]]) {
  test(`AWA-230 registrar con el teclado abierto en ${width}×${height}`, async ({ browser }, info) => {
    const { baseURL, timezoneId } = info.project.use;
    const context = await browser.newContext({ baseURL, timezoneId, viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    const history = await openHistory(page, "es", true);
    await page.getByRole("button", { name: "Ver mediciones", exact: true }).click();
    const scroll = page.locator(".wv-scroll");
    const tabs = page.getByRole("tablist", { name: "Mediciones", exact: true });
    await expect.poll(async () => (await tabs.boundingBox()).y).toBeLessThan(260);
    // Ningún contenido ensancha la página.
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const register = history.getByRole("button", { name: "Registrar", exact: true });
    await register.click({ trial: true });
    const before = await scroll.evaluate((el) => el.scrollTop);
    const place = await register.boundingBox();
    await register.click();

    const sheet = page.locator("ion-modal.wv-sheet");
    const field = sheet.locator('ion-input[name="vital-value"] input');
    const save = sheet.getByRole("button", { name: "Guardar medición", exact: true });
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("inputmode", "numeric");
    for (const input of await sheet.locator("input.native-input").all()) {
      // Por debajo de 16 px iOS acerca la página al enfocar.
      expect(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    }

    await keyboard(page, keys);
    await expect(page.locator("html")).toHaveClass(/kb-open/);
    const visible = height - keys;
    const bottom = async (target) => {
      const box = await target.boundingBox();
      return box ? box.y + box.height : Infinity;
    };
    // El campo y Guardar caben a la vez sobre el teclado, con aire.
    await expect.poll(() => bottom(save)).toBeLessThanOrEqual(visible - 8);
    expect((await field.boundingBox()).y).toBeGreaterThanOrEqual(8);
    expect(await bottom(field)).toBeLessThan((await save.boundingBox()).y);
    await expect(page.getByRole("navigation", { name: "Secciones", exact: true })).not.toBeInViewport();

    // Cerrar sin guardar conserva lo escrito y devuelve la pantalla a su sitio.
    await field.fill("68");
    // Con el dedo, como en el teléfono: el ratón quita el foco al pulsar y mueve la hoja antes de soltar.
    await sheet.getByRole("button", { name: "Cerrar", exact: true }).tap();
    await expect(sheet).toBeHidden();
    await keyboard(page, 0);
    await expect(page.locator("html")).not.toHaveClass(/kb-open/);
    expect(await scroll.evaluate((el) => el.scrollTop)).toBe(before);
    await expect.poll(async () => (await register.boundingBox()).y).toBeCloseTo(place.y, 0);
    await register.click();
    await expect(field).toHaveValue("68");
    await save.click();
    await expect(sheet).toBeHidden();
    await expect(history.getByText("68 lpm", { exact: true })).toBeVisible();
    await context.close();
  });
}

test("AWA-230 presión: dos campos, paso solo al segundo y Guardar sobre el teclado en 375×667", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const history = await openHistory(page, "es", false);
  await page.getByRole("button", { name: /^Presión arterial: / }).click();
  await expect(page.getByRole("tab", { name: "Presión arterial" })).toHaveAttribute("aria-selected", "true");
  await history.getByRole("button", { name: "Registrar", exact: true }).click();
  const sheet = page.locator("ion-modal.wv-sheet");
  const systolic = sheet.getByRole("textbox", { name: "Sistólica (mmHg)", exact: true });
  const diastolic = sheet.getByRole("textbox", { name: "Diastólica (mmHg)", exact: true });
  await expect(systolic).toBeFocused();
  await expect(systolic).toHaveAttribute("inputmode", "decimal");
  await keyboard(page, 260);
  await page.keyboard.type("118");
  await expect(diastolic).toBeFocused();
  await page.keyboard.type("76");
  await expect(systolic).toHaveValue("118");
  await expect(diastolic).toHaveValue("76");
  const save = sheet.getByRole("button", { name: "Guardar medición", exact: true });
  for (const target of [systolic, diastolic, save]) {
    await expect.poll(async () => {
      const box = await target.boundingBox();
      return box.x >= 0 && box.x + box.width <= 375 && box.y >= 8 && box.y + box.height <= 667 - 260 - 8;
    }).toBe(true);
  }
  await save.click();
  await expect(sheet).toBeHidden();
  await expect(history.getByText("118/76 mmHg", { exact: true })).toBeVisible();
});

for (const [width, height] of [[375, 812], [393, 852], [440, 956]]) {
  test(`AWA-230 Vita flota sin tapar y la principal es la entrada en ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const history = await openHistory(page, "es", true);
    const scroll = page.locator(".wv-scroll");
    const vita = page.locator(".hm2-dock-vita");
    const top = () => scroll.evaluate((el) => el.scrollTop);
    const above = async (target) => {
      const [box, orb] = [await target.boundingBox(), await vita.boundingBox()];
      expect(box.y + box.height).toBeLessThanOrEqual(orb.y + 1);
    };

    // Se entra por la principal, desde arriba, y los tabs no asoman.
    const records = page.getByRole("button", { name: "Ver mediciones", exact: true });
    await expect(page.getByText("Registra tus mediciones de bienestar de hoy.", { exact: true })).toBeInViewport();
    expect(await top()).toBe(0);
    await expect(page.getByRole("tablist", { name: "Mediciones", exact: true })).not.toBeInViewport();
    await above(records);

    await records.click();
    const view = await scroll.evaluate((el) => el.clientHeight);
    await expect.poll(top).toBeGreaterThanOrEqual(view - 1);
    await above(history.getByRole("button", { name: "Registrar", exact: true }));

    // Al final del scroll, la última lectura también sube por encima de Vita.
    await scroll.evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
    await above(history.locator(".wv-days > li").last());

    await scroll.evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
    await expect(records).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: /^Frecuencia cardíaca: / }).click();
    await expect.poll(top).toBeGreaterThanOrEqual(view - 1);
  });
}
