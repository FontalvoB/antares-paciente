/** Ejecutar contra Vite local. Las solicitudes de la cuenta de prueba se interceptan. */
import { chromium, expect as baseExpect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";
const expect = baseExpect.configure({ timeout: 45000 });

const baseURL = "http://127.0.0.1:" + (process.env.IOSUI_PORT ?? "5289");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 440, height: 956 },
    timezoneId: "America/Bogota", locale: "es-CO", isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  await installFixture(context, baseURL, "es", { timeZoneId: "America/Bogota", localDate, supplements: true });
  const start = Date.parse(localDate + "T12:00:00-05:00");
  await page.clock.install({ time: start });
  const scheduledAt = new Date(start - 60000).toISOString();
  const treatment = { name: "Medicamento de prueba", id: "test", dosage: 1, unit: "unidad",
    productType: "medication", origin: "staff_recorded", status: "active", startDate: localDate, revision: 1, times: ["11:59"] };
  let enabled = false, legacy = false, reject = true, snoozedUntil = null;
  const writes = [];
  await page.route("**/api/v1/me/capabilities", route => route.fulfill({ json: {
    modules: { medications: { enabled: true, canView: true, canManage: true, canSnooze: enabled } },
  } }));
  await page.route("**/api/v1/me/medications**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/doses/d/snooze") && route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      writes.push(body);
      if (reject) return route.fulfill({ status: 409, json: {} });
      snoozedUntil = new Date(start + body.minutes * 60000).toISOString();
      return route.fulfill({ status: 204 });
    }
    if (!path.endsWith("/me/medications")) return route.fallback();
    return route.fulfill({ json: { version: legacy ? undefined : "1", treatments: [treatment],
      doses: [{ ...treatment, id: "d", treatmentId: treatment.id, status: "pending", scheduledAt,
        snoozedUntil: legacy ? undefined : snoozedUntil }], history: [], summary: { activeTreatments: 1 } } });
  });
  const card = page.locator(".medications-dose");
  const open = async () => {
    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.getByRole("button", { name: "Ver todo" }).first().click({ timeout: 65000 });
    await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Medica/ }).first().click();
    await expect(card).toContainText("Medicamento de prueba");
  };
  const shot = async name => {
    if (!process.env.IOSUI_SHOTS) return;
    await page.waitForTimeout(800); await card.scrollIntoViewIfNeeded();
    for (const colorScheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(500);
      await page.screenshot({ path: process.env.IOSUI_SHOTS + "/med-" + name + "-despues-large-" + colorScheme + ".png" });
    }
  };
  await open();
  await expect(card.locator(".medications-snooze")).toHaveCount(0);
  enabled = true;
  await open();
  const quick = card.getByText("Posponer 15 min", { exact: true });
  await quick.click();
  await expect.poll(() => writes.length).toBe(1);
  await expect(quick).toBeEnabled();
  await expect(page.locator(".medications-page")).toHaveCSS("opacity", "1");
  await shot("posponer");
  reject = false;
  await quick.click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1]).toEqual({ scheduledAt, minutes: 15 });
  await page.waitForTimeout(1200);
  await shot("pospuesto");
  await open();
  await expect(card).toContainText("Recordatorio pospuesto hasta las 12:15");
  await expect(card).toContainText("11:59");
  await expect(quick).toHaveCount(0);
  await expect(page.getByText("1 más tarde", { exact: true })).toBeVisible();
  await page.clock.fastForward(15 * 60000);
  await expect(quick).toBeVisible();
  await expect(page.getByText("1 por registrar ahora", { exact: true })).toBeVisible();
  legacy = true;
  await open();
  await page.clock.setSystemTime(start);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const button = card.getByText("Posponer recordatorio", { exact: true });
  await button.click();
  await page.locator(".action-sheet-button").filter({ hasText: "30 minutos" }).click();
  await expect(card).toContainText("Recordatorio pospuesto hasta las 12:30");
  await page.clock.setSystemTime(start + 31 * 60000);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(button).toBeVisible();
  expect(writes).toHaveLength(3);
  expect(writes[2]).toEqual({ scheduledAt, minutes: 30 });
} finally {
  await browser.close();
}
