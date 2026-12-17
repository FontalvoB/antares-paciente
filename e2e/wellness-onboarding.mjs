/**
 * QA manual · Alta pagada, objetivo, Inicio y primer día (KAN-136/146 en la app
 * actual). Chromium con la API sintética de e2e/fixtures/kan173.mjs en modo
 * activación, a 390 y 320 px. Ver la base y el servidor en e2e/fixtures/manual-qa.mjs.
 *
 * 1. Entrada → «Activa tu cuenta» (correo, nombre, código y contraseña).
 * 2. Términos y privacidad de la cuenta en una pantalla.
 * 3. Objetivo de una pregunta por pantalla: objetivo, datos, contacto de
 *    emergencia, actividad, preferencias, PAR-Q, NQS, términos y revisión.
 * 4. «Generar mi plan» → Inicio («Para ahora», barra con Vita, SOS en la cabecera).
 * 5. Protocolo diario: sesión guiada, «Lo comí», vitales a mano, ánimo y cofre.
 * 6. Cerrar el día sin conexión → guardado local → sincronizado al volver la red.
 * 7. Barra inferior: Nutrición, Ejercicio, Perfil («Mi plan») e Inicio.
 */
import assert from "node:assert/strict";
import { installFixture } from "./fixtures/kan173.mjs";
import { back, dismissVita, dock, expect, origin, runWidths } from "./fixtures/manual-qa.mjs";

await runWidths("wellness-onboarding", async ({ page, context, shot }) => {
  // Mediodía en Bogotá del día del fixture (Motor: 2026-11-29, día 1).
  // Reloj instalado que avanza solo; la sesión se adelanta con fastForward.
  await page.clock.install({ time: new Date("2026-11-29T12:00:00-05:00") });
  const fixture = await installFixture(context, origin, "es", { activation: true, timeZoneId: "America/Bogota" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const steps = (done) => page.getByText(`${done} de 5 pasos`, { exact: true });

  // 1) Activación de la cuenta pagada.
  await page.goto(origin);
  await expect(button("Activa tu cuenta")).toBeVisible({ timeout: 60_000 });
  await shot("01-entrada");
  await button("Activa tu cuenta").click();
  const start = page.getByRole("form", { name: "Activa tu cuenta" });
  await start.locator("input[type=email]").fill("qa@example.invalid"); // correo con membresía pagada en el fixture
  await button("Continuar").click();
  await expect(heading("Crea tu cuenta")).toBeFocused();
  const signup = page.getByRole("form", { name: "Crea tu cuenta" });
  for (const [id, value] of Object.entries({
    "activation-first-name": "Ana",
    "activation-last-name": "QA",
    "activation-code": "K7MP-4X9T",
    "activation-password": "Segura123!",
    "activation-confirm": "Segura123!",
  })) {
    const input = signup.locator(`#${id}.hydrated input`);
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }
  await shot("02-crea-tu-cuenta");
  await button("Crear cuenta").click();

  // 2) Documentos de la cuenta: los dos en una pantalla, cada uno con su aceptación.
  const documents = ["QA Terms", "QA Privacy"].map((title) => page.getByRole("region", { name: title, exact: true }));
  for (const document of documents) await expect(document).toBeVisible();
  await expect(button("Aceptar y continuar")).toBeDisabled();
  await shot("03-consentimientos");
  for (const document of documents) {
    await document.getByRole("checkbox", { name: "He leído y acepto el documento mostrado.", exact: true }).click();
  }
  await button("Aceptar y continuar").click();

  // 3) Objetivo: una pregunta o un grupo corto por pantalla.
  const wizard = page.locator(".wl-wizard--stepped");
  const at = async (key, title, label) => {
    await expect(wizard).toHaveAttribute("data-screen", key, { timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    await dismissVita(page);
    if (label) await shot(label);
  };
  const advance = () => button("Continuar").press("Enter");
  const field = (name) => page.locator(`ion-input[data-wl-field="${name}"] input`);

  await at("goal", "Tu objetivo", "04-objetivo");
  await button("Bajar de peso").click();
  await advance();
  await at("data", "Tus datos");
  await field("name").fill("Ana");
  await button("Femenino").click();
  for (const [name, value] of [["age", 34], ["heightCm", 165], ["weightKg", 72], ["waistCm", 82], ["targetWeightKg", 65]]) {
    await field(name).fill(String(value));
  }
  await shot("05-datos");
  await advance();
  const contacts = page.getByRole("region", { name: "Contactos de emergencia", exact: true });
  await at("contacts-main", "Contactos de emergencia");
  await advance();
  await expect(contacts.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("El contacto principal requiere nombre y teléfono.");
  await contacts.locator('ion-input[id$="-name"] input').first().fill("Luis QA");
  await contacts.locator('ion-input[id$="-cel"] input').first().fill("3001234567");
  await shot("06-contacto");
  await advance();
  await at("activity", "Actividad y ritmo");
  await page.locator(".wl-option").filter({ hasText: "Ligero" }).click();
  await shot("07-actividad");
  await advance();
  await at("preferences", "Preferencias de alimentación", "08-preferencias");
  await advance();
  for (const [key, title, count, label] of [
    ["parq", "Seguridad del ejercicio", 7, "09-parq"],
    ["nqs", "Seguridad de la nutrición", 6, "10-nqs"],
  ]) {
    await at(key, title);
    const questions = page.locator(".wl-question");
    await expect(questions).toHaveCount(count);
    for (let index = 0; index < count; index += 1) {
      await questions.nth(index).getByRole("button", { name: "No", exact: true }).click();
    }
    await expect(page.getByText(`${count} de ${count} respondidas`, { exact: true })).toBeVisible();
    await shot(label);
    await advance();
  }
  await at("terms", "Términos y aviso de bienestar");
  await page.locator('ion-checkbox[data-wl-field="terms"]').click();
  await shot("11-terminos");
  await advance();
  await at("review-plan", "Revisa tus elecciones", "12-revision-plan");
  await advance();
  await at("review", "Revisa tus elecciones", "13-revision");

  // 4) Generar el plan lleva directo a Inicio.
  const generated = Date.now();
  await button("Generar mi plan").press("Enter");
  await expect(heading("Para ahora")).toBeVisible({ timeout: 30_000 });
  const homeMs = Date.now() - generated;
  await expect(dock(page)).toBeVisible();
  await expect(button("Abrir SOS de emergencia")).toBeVisible();
  await dismissVita(page);
  await shot("14-inicio");

  // 5) Protocolo diario desde «Ver todo».
  await button("Ver todo en Explorar").click();
  await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Protocolo/ }).first().click();
  await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
  await dismissVita(page);
  await expect(steps(0)).toBeVisible();
  await expect(page.locator(".pr-step.is-locked")).toBeVisible();
  await shot("15-protocolo");
  const focus = (name) => page.locator(".pr-focus").getByRole("button", { name });
  const backToProtocol = async () => {
    await back(page, "Volver al protocolo");
    await expect(page.getByRole("heading", { name: "Protocolo diario" })).toBeVisible();
  };

  await focus(/^Empezar sesión/).click();
  await expect(heading("Datos sensibles")).toBeVisible();
  await expect(button("Continuar")).toBeDisabled();
  await page.getByRole("checkbox", { name: "Acepto el uso de mis datos sensibles para mi plan de bienestar." }).click();
  await button("Continuar").click();
  await dismissVita(page);
  await button("Empezar sesión guiada").click();
  await expect(page.locator(".ex-countdown")).toBeVisible();
  await expect(button("Abrir SOS de emergencia")).toBeVisible();
  await shot("16-sesion");
  // El ejercicio cuenta solo si su cuenta atrás llega a cero (antes, «Terminar» es saltar).
  const ended = page.locator(".ex-countdown.is-ended");
  for (let tick = 0; tick < 20 && !(await ended.count()); tick += 1) await page.clock.runFor(30_000);
  await expect(ended).toBeVisible();
  await page.locator(".ex-session-actions .ex-primary").click();
  await expect(heading("¡Sesión hecha!")).toBeVisible();
  await backToProtocol();
  await expect(steps(1)).toBeVisible();

  await focus("Registrar comida").click();
  await expect(page.getByRole("heading", { name: "Nutrición", level: 1 })).toBeVisible();
  await dismissVita(page);
  await page.locator(".wl-diet-now").getByRole("button", { name: /Lo comí/ }).click();
  await expect.poll(() => fixture.writes.steps.map(({ step }) => step)).toEqual(["exercise", "diet"]);
  await backToProtocol();
  await expect(steps(2)).toBeVisible();

  await focus("Medir ahora").click();
  await expect(heading("Signos vitales")).toBeFocused();
  await page.getByRole("region", { name: "Mediciones" }).getByRole("button", { name: /^Peso/ }).click();
  await page.locator('ion-input[name="vital-value"] input').pressSequentially("72");
  await button("Guardar medición").click();
  await expect(page.getByRole("region", { name: "Historial" }).getByText("72 kg", { exact: true })).toBeVisible();
  await shot("17-vitales");
  await backToProtocol();
  // Vitales se confirma a mano: «Ya lo hice» y confirmación.
  await focus("Ya lo hice").click();
  await focus("Sí, ya lo hice").click();
  await expect(steps(3)).toBeVisible();
  await focus("Bien").click();
  await expect(steps(4)).toBeVisible();
  await shot("18-cofre-listo");
  await focus("Abrir cofre").click();
  await expect(steps(5)).toBeVisible();
  await shot("19-cofre-abierto");

  // 6) Cerrar el día sin conexión: se guarda en el equipo y se sincroniza al volver.
  await button("Cerrar el día").click();
  const form = page.getByRole("form", { name: "Registro de hoy" });
  await expect(form).toBeVisible();
  const submit = button("Guardar y cerrar el día");
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: "Revisa los valores marcados antes de cerrar el día." })).toBeVisible();
  await expect(form.locator('[data-field="sleepHours"]')).toBeFocused();
  await shot("20-cierre-formulario");
  // El sueño arranca en 7,5 h: se mueve y vuelve, como un arrastre real.
  await form.getByRole("slider", { name: "Sueño", exact: true }).evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    for (const value of ["6.5", "7.5"]) {
      setter.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await form.getByRole("radiogroup", { name: "Energía", exact: true }).getByRole("radio", { name: "Energía 4 de 5" }).click();
  await form.getByRole("button", { name: "Bajar dolor", exact: true }).click();
  await form.getByRole("radiogroup", { name: "¿Cuánto seguiste tu plan?" }).getByRole("radio", { name: "Casi", exact: true }).click();
  await page.getByRole("radio", { name: "Sí", exact: true }).check();
  await context.setOffline(true);
  await submit.click();
  await expect(heading("Día cerrado")).toBeFocused();
  await expect(page.getByText("Guardado en este dispositivo. Se sincronizará al volver la conexión.", { exact: true })).toBeVisible();
  assert.deepEqual(fixture.writes.closures, [], "sin red no debe enviarse el cierre");
  await shot("21-cierre-pendiente");
  await context.setOffline(false);
  await expect(page.getByText("Cierre sincronizado.", { exact: true })).toBeVisible();
  assert.equal(fixture.writes.closures.length, 1);
  await shot("22-cierre-sincronizado");

  // 7) Barra inferior.
  await back(page, "Volver al inicio");
  await expect(heading("Para ahora")).toBeVisible();
  for (const [tab, target, label] of [
    ["Nutrición", page.getByRole("heading", { name: "Nutrición", level: 1 }), "23-nav-nutricion"],
    ["Ejercicio", page.getByRole("heading", { level: 1 }).first(), "24-nav-ejercicio"],
    ["Perfil", page.getByRole("region", { name: "Mi plan" }), "25-nav-perfil"],
    ["Inicio", heading("Para ahora"), "26-nav-inicio"],
  ]) {
    await dock(page).getByRole("button", { name: tab, exact: true }).click();
    await expect(target).toBeVisible();
    await dismissVita(page);
    await shot(label);
  }
  assert.deepEqual(fixture.writes.activation, [
    "/api/auth/paid-activation/demo/app/check-activation",
    "/api/auth/paid-activation/demo/app/complete-manual",
    "/api/auth/login",
  ]);
  return { homeMs, steps: fixture.writes.steps.map(({ step }) => step) };
});
