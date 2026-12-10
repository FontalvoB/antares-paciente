import assert from "node:assert/strict";
import { chromium, expect as playwrightExpect, webkit } from "playwright/test";
import { createServer } from "vite";
import { installWelcomeBridge } from "./paid-welcome-bridge.mjs";

// La única simulación de cliente es el puente SO → Capacitor. Checkout, SMTP,
// autenticación, datos de cuenta y generación usan servicios QA reales locales.
function loopback(name) {
  const url = new URL(process.env[name]);
  assert.equal(url.protocol, "http:");
  assert.equal(url.hostname, "127.0.0.1");
  return url.origin;
}
const web = loopback("COP_E2E_PAID_WEB_URL");
const inbox = loopback("COP_E2E_PAID_INBOX_URL");
const gateway = loopback("COP_E2E_PAID_GATEWAY_URL");
const origin = new URL(process.env.COP_E2E_PAID_WELCOME_ORIGIN).origin;
assert.equal(origin, "https://paid-welcome.example.test", "Usa el dominio sintético del fixture de Staging.");
const email = process.env.COP_E2E_PAID_BUYER;
assert.match(email ?? "", /^[a-z0-9-]+@example\.test$/);
const password = "Synthetic-QA9!password";
const expect = playwrightExpect.configure({ timeout: 15_000 });

process.env.VITE_GATEWAY_BASE_URL = gateway;
process.env.VITE_PAID_WELCOME_LINK_ORIGIN = origin;
const app = await createServer({ logLevel: "error", server: { host: "127.0.0.1", port: 0 } });
await app.listen();
const appUrl = `http://127.0.0.1:${app.httpServer.address().port}/`;
const browser = await (process.env.COP_E2E_PAID_ENGINE === "webkit" ? webkit : chromium).launch();

try {
  const checkout = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await checkout.goto(web + "/membresia");
  await checkout.locator('label.m-plan:has(input[value="monthly"])').click();
  await checkout.getByRole("button", { name: "Continuar a la demostración" }).click();
  await checkout.getByRole("textbox", { name: "Correo electrónico", exact: true }).fill(email);
  const confirmed = checkout.waitForResponse((response) => response.request().method() === "POST"
    && new URL(response.url()).pathname === "/api/auth/paid-activation/demo/confirm");
  await checkout.getByRole("button", { name: "Confirmar pago simulado" }).click();
  const confirmation = await confirmed;
  assert.equal(confirmation.status(), 202);
  const { paymentId } = await confirmation.json();
  await expect(checkout.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();

  let message;
  await expect.poll(async () => {
    const { messages } = await fetch(inbox + "/api/v1/messages").then((response) => response.json());
    for (const item of messages.filter((entry) => entry.To.some((recipient) => recipient.Address === email))) {
      const received = await fetch(inbox + "/api/v1/message/" + item.ID).then((response) => response.json());
      if (received.Text?.includes(`#paymentId=${paymentId}&`)) { message = received; return true; }
    }
    return false;
  }, { message: "Checkout sent a welcome message through SMTP into Mailpit" }).toBe(true);
  const mail = await browser.newPage();
  await mail.route("**/*", (route) => route.abort());
  await mail.setContent(message.HTML);
  const launchUrl = await mail.getByRole("link", { name: "Abrir la app", exact: true }).getAttribute("href");
  assert.ok(launchUrl);
  const link = new URL(launchUrl);
  assert.equal(link.origin, origin);
  assert.equal(link.pathname, "/activar-membresia");
  assert.equal(link.search, "");
  assert.equal(new URLSearchParams(link.hash.slice(1)).get("paymentId"), paymentId);
  assert.ok(message.Text.includes(launchUrl));

  const session = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await session.addInitScript(installWelcomeBridge, { launchUrl, duplicateLaunchEvent: true });
  const page = await session.newPage();
  const next = () => page.getByRole("button", { name: "Continuar", exact: true }).click();
  const fill = (name, value) => page.getByLabel(name, { exact: true }).fill(value);
  const heading = (name) => expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.goto(appUrl);
  await expect(page.getByLabel("Correo de tu membresía")).toHaveValue(email);
  const returning = process.env.COP_E2E_PAID_EXISTING === "true";
  if (returning) {
    await heading("Ya tienes una cuenta");
    await fill("Contraseña", password);
    await page.getByRole("button", { name: "Iniciar sesión y continuar", exact: true }).click();
  } else {
    await heading("Tu nombre");
    await fill("Nombre", "Ana");
    await fill("Apellido", "Prueba");
    await next();
    await fill("Nueva contraseña", password);
    await fill("Confirmar contraseña", password);
    await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
    // Términos y privacidad se aceptan ya con sesión, antes del cuestionario.
    // AWA-110: Términos y Privacidad en una sola pantalla, un recibo por documento.
    await heading("Tu membresía está activa");
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.click();
    await page.getByRole("button", { name: "Aceptar y continuar", exact: true }).click();
  }
  // AWA-110: el cuestionario va paso a paso, una pregunta o grupo corto por pantalla.
  const wizard = page.locator(".wl-wizard--stepped");
  const at = (key) => expect(wizard).toHaveAttribute("data-screen", key);
  const input = (name) => page.locator(`ion-input[data-wl-field="${name}"] input`);
  await heading("Tu objetivo");
  await page.getByRole("button", { name: "Bajar de peso", exact: true }).click();
  await next();
  await heading("Tus datos");
  // Tus datos en una sola pantalla: nombre, sexo, edad y las cuatro medidas.
  await at("data");
  await expect(input("name")).toHaveValue("Ana Prueba");
  await page.getByRole("button", { name: "Femenino", exact: true }).click();
  await input("age").fill("35");
  for (const [name, value] of Object.entries({ heightCm: 165, weightKg: 74, waistCm: 88, targetWeightKg: 68 })) await input(name).fill(String(value));
  await next();
  // Contactos (si falta el principal): toda la sección en una pantalla.
  // Esperar a salir de la pantalla anterior antes de decidir si hay contactos.
  await expect(wizard).not.toHaveAttribute("data-screen", "data");
  if (!returning) await at("contacts-main");
  if ((await wizard.getAttribute("data-screen")) === "contacts-main") {
    const contacts = page.getByRole("region", { name: "Contactos de emergencia", exact: true });
    await contacts.locator('ion-input[id$="-name"] input').first().fill("Luis Prueba");
    await contacts.locator('ion-input[id$="-cel"] input').first().fill("3001234567");
    await next();
  }
  // Nivel de actividad y ritmo en la misma pantalla.
  await at("activity");
  await page.locator(".wl-option").filter({ hasText: "Ligero" }).click();
  await next();
  await at("preferences");
  await next();
  for (const [key, count] of [["parq", 7], ["nqs", 6]]) {
    await at(key);
    const questions = wizard.locator(".wl-question");
    await expect(questions).toHaveCount(count);
    for (let index = 0; index < count; index++) {
      await questions.nth(index).getByRole("button", { name: "No", exact: true }).click();
    }
    await next();
  }
  await at("terms");
  await page.locator('ion-checkbox[data-wl-field="terms"]').click();
  await next();
  await heading("Revisa tus elecciones");
  await next();
  await at("review");
  await page.getByRole("button", { name: "Generar mi plan", exact: true }).click();
  await expect(page.locator(".hm2-today-ready")).toBeVisible();

  await page.evaluate((url) => window.__deliverPaidWelcomeLink(url), launchUrl);
  await expect(page.getByRole("alert").getByText("No es posible continuar la activación con este enlace.")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(page.locator(".hm2-today-ready")).toBeVisible();
  console.log(`PASS (${browser.browserType().name()}, ${returning ? "existing" : "new"} account) simulated checkout → SMTP HTML/text → in-app goal → generated Home → one-time link`);
} finally {
  await browser.close();
  await app.close();
}
