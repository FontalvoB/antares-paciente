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
  const plan = { id: "qa", name: "Medicamento de prueba", dosage: 1, unit: "unidad",
    minIntervalMinutes: 360, maxPerDay: 2, timeZone: "America/Bogota" };
  const history = [], writes = [];
  let mode = "empty";
  await page.route("**/api/v1/me/medications/prn**", route => {
    const request = route.request();
    const reply = (json, status = 200) => route.fulfill({ status, json });
    if (request.method() === "GET") {
      if (request.url().endsWith("/intakes")) return reply(history);
      if (mode === "error") return reply({}, 500);
      return reply(mode === "empty" ? [] : [mode === "partial" ? { ...plan, unit: null } : plan]);
    }
    const body = request.postDataJSON();
    writes.push(body);
    if (mode === "fail") return reply({}, 503);
    if (mode === "interval" || mode === "max")
      return reply({ detail: mode === "max" ? "VITA_CAPTURE_PRN_LIMIT: Máximo diario alcanzado." : "VITA_CAPTURE_PRN_INTERVAL: Intervalo mínimo pendiente." }, 409);
    history.push({ ...body, regimenId: plan.id, id: "one" });
    return reply(history[0]);
  });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.getByRole("button", { name: "Ver todo" }).first().click({ timeout: 65000 });
  await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Medica/ }).first().click();
  const section = page.locator(".med-prn");
  const button = name => section.getByRole("button", { name, exact: true });
  const tap = name => button(name).click();
  const shot = async name => {
    if (!process.env.IOSUI_SHOTS) return;
    await section.evaluate(el => el.scrollIntoView({ block: "center" }));
    for (const colorScheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(500);
      await page.screenshot({ path: process.env.IOSUI_SHOTS + "/med-" + name + "-despues-large-" + colorScheme + ".png" });
    }
  };
  await expect(section).toContainText("No tienes pautas");
  await shot("vacio");
  mode = "error";
  await tap("Actualizar");
  await expect(section).toContainText("No pudimos cargar");
  await shot("error");
  mode = "partial";
  await tap("Actualizar");
  await expect(section).toContainText("Faltan datos");
  await expect(button("Registrar toma")).toHaveCount(0);
  await shot("parcial");
  mode = "ideal";
  await tap("Actualizar");
  await expect(section).toContainText("6 h");
  await shot("hoy");
  await tap("Registrar toma");
  await tap("Cancelar");
  expect(writes).toHaveLength(0);
  await tap("Registrar toma");
  await section.locator("input").fill("Prueba");
  await shot("confirmar");
  mode = "fail";
  await tap("Confirmar registro");
  await expect(section).toContainText("No pudimos guardar");
  mode = "ideal";
  await tap("Reintentar");
  await expect(section.locator("li")).toHaveText(/Prueba/);
  expect(writes[0]).toEqual(writes[1]);
  expect(Object.keys(writes[0]).sort()).toEqual(["clientRequestId", "occurredAt", "reason"]);
  await shot("registrado");
  for (const conflict of ["interval", "max"]) {
    mode = conflict;
    await tap("Registrar toma");
    await tap("Confirmar registro");
    await expect(section.getByRole("alert")).toContainText("Consulta con tu médico.");
    await expect(section.getByRole("alert")).toContainText(conflict === "max" ? "máximo diario" : "intervalo");
    await expect(section.locator("li")).toHaveCount(1);
    await shot(conflict);
    await tap("Actualizar");
  }
  expect(writes[2].clientRequestId).not.toEqual(writes[1].clientRequestId);
  console.log("MED-A1 OK");
} finally {
  await browser.close();
}
