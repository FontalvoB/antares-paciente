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
    few: "No hay datos suficientes para mostrar una tendencia.",
    unavailable: "Tendencia no disponible.",
    empty: "Sin registros en este período.",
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
    unavailable: "Trend unavailable.",
    empty: "No records in this period.",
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
      await expect(history.getByRole("status")).toContainText(copy.disclaimer);
      await expect(history.getByRole("img")).toBeVisible();
      await expect(rows.first()).toContainText(copy.watch);
      await expect(
        rows.first().getByRole("heading", { name: copy.revisions }),
      ).toBeVisible();

      await selectDays(90);
      await expect(rows).toHaveCount(4);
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
