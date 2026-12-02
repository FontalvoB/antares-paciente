import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect as playwrightExpect } from "playwright/test";
import { build, createServer, preview } from "vite";
import { installWelcomeBridge } from "./paid-welcome-bridge.mjs";

const expect = playwrightExpect.configure({ timeout: 5_000 });
const production = process.argv.includes("--production");
const welcomeOrigin = production ? "https://agenticwellness.ai" : "https://welcome.example.invalid";
const activation = "/api/auth/paid-activation/demo/app";
const patientId = "97ec95b1-0622-438e-ad29-a9021b0530c7";
const otherPatientId = "3ee53e13-e517-47ce-927d-8a68cb476aa1";
const paymentId = "1834e6da-01df-430a-a52d-a2594c022a33";
const email = "paid-welcome@example.invalid";
const token = "fixture-valid-invitation-token";
const expiredToken = "fixture-expired-invitation-token";
const ticket = "fixture-limited-setup-ticket";
const jwtFor = (sub) => `fixture.${Buffer.from(JSON.stringify({ sub, exp: Date.now() / 1_000 + 3600 })).toString("base64url")}.fixture`;
const jwt = jwtFor(patientId);
const otherJwt = jwtFor(otherPatientId);
const documents = [
  { code: "terms", versionId: "13b07ba7-9681-4c1c-b3d3-906ed3bceb20", title: "Terms for QA", content: "Fixture terms" },
  { code: "privacy", versionId: "56fc3940-e5c1-407f-9c7b-7d6396ac8e04", title: "Privacy for QA", content: "Fixture privacy" },
];
const invite = (fragmentToken = token, lang = "es", origin = welcomeOrigin) =>
  `${origin}/${lang === "es" ? "activar-membresia" : "activate-membership"}#paymentId=${paymentId}&token=${fragmentToken}&lang=${lang}`;

if (!production) process.env.VITE_PAID_WELCOME_LINK_ORIGIN = welcomeOrigin;
process.env.VITE_ENFORCE_ACCOUNT_LEGAL_CONSENTS = "false";
process.env.VITE_WEB_SAME_ORIGIN = "true";
const output = production || process.argv.includes("--build") ? await mkdtemp(join(tmpdir(), "paid-welcome-build-")) : null;
const binding = { host: "127.0.0.1", port: 0 };
const release = { logLevel: "error", mode: production ? "production" : "staging", build: { outDir: output } };
if (output) await build(release);
const server = output ? await preview({ ...release, preview: binding })
  : await createServer({ logLevel: "error", server: binding });
if (!output) await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch();

async function scenario(options, exercise) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const calls = [];
  let linked = false;
  let session = options.otherAccount ? otherJwt : null;
  let failOnce = Boolean(options.retry);
  try {
    await context.addInitScript(installWelcomeBridge, options);
    await context.addInitScript(() => localStorage.setItem("antares_lang", "es"));
    await context.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const body = request.postDataJSON();
      const reply = (json, status = 200) => route.fulfill({ json, status });
      if (path.startsWith(activation) || path === "/api/auth/logout") calls.push([path, body]);
      if (path === activation + "/prepare") {
        assert.equal(request.headers().authorization, undefined, "The invitation does not use an ambient session");
        if (body?.token === expiredToken) return reply({ code: "invalid_activation_link" }, 400);
        if (failOnce) {
          failOnce = false;
          return reply({}, 503);
        }
        assert.deepEqual(body, { paymentId, token });
        return reply(options.returning
          ? { status: "sign_in_required", email, setupTicket: ticket }
          : { status: "setup_required", email, setupTicket: ticket, documents });
      }
      if (path === activation + "/complete") {
        assert.deepEqual(body, {
          setupTicket: ticket, firstName: "Ana", lastName: "Prueba", emergencyName: "Sam Prueba",
          emergencyPhone: "+573001234567", password: "Welcome123!",
          versionIds: documents.map((doc) => doc.versionId),
        });
        linked = true;
        return reply({ status: "linked" });
      }
      if (path === activation + "/redeem") {
        assert.equal(request.headers().authorization, "Bearer " + jwt);
        assert.deepEqual(body, { setupTicket: ticket });
        linked = true;
        return reply({ status: "linked" });
      }
      if (path === "/api/auth/login") {
        assert.equal(body.email, email);
        assert.equal(body.password, "Welcome123!");
        assert.equal(body.application, "app");
        session = jwt;
        return reply({ accessToken: jwt, tokenType: "Bearer", expiresIn: 3600 });
      }
      if (path === "/api/auth/refresh") {
        return session
          ? reply({ accessToken: session, tokenType: "Bearer", expiresIn: 3600 })
          : reply({ code: "missing" }, 401);
      }
      if (path === "/api/auth/logout") {
        session = null;
        return reply({});
      }
      if (path === "/api/auth/me") return request.headers().authorization === "Bearer " + otherJwt
        ? reply({ id: otherPatientId, firstName: "Other", lastName: "Profile", email: "other@example.invalid" })
        : reply({ id: patientId, firstName: "Ana", lastName: "Prueba", email });
      if (path === "/api/v1/me/patient-profile") return request.headers().authorization === "Bearer " + otherJwt
        ? reply({ patientId: otherPatientId, firstName: "Other", lastName: "Profile", email: "other@example.invalid" })
        : reply({ patientId, firstName: "Ana", lastName: "Prueba", email });
      if (path === activation + "/status") {
        assert.equal(request.headers().authorization, "Bearer " + jwt);
        return reply({ hasPaidJourney: linked });
      }
      if (path === "/api/v1/wellness/journey/latest") return reply({ code: "no_generation" }, 404);
      return reply([]);
    });
    const page = await context.newPage();
    await page.goto(url);
    await exercise(page, calls);
    assert.equal(await page.evaluate(([a, b]) =>
      [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some(value => value.includes(a) || value.includes(b)),
    [token, ticket]), false, "Only the ordinary app session is persisted, not activation credentials");
  } finally {
    await context.close();
  }
}

const next = (page) => page.getByRole("button", { name: "Continuar", exact: true }).click();
const fill = (page, name, value) => page.getByLabel(name, { exact: true }).fill(value);
const goal = (page, name = "Tu objetivo") => expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

try {
  await scenario({ launchUrl: invite(), duplicateLaunchEvent: true }, async (page, calls) => {
    await expect.poll(() => calls.filter(([p]) => p.endsWith("/prepare")).length,
      { message: "A cold-start welcome link should prepare its setup exactly once" }).toBe(1);
    await expect(page.getByLabel("Correo de tu membresía")).toHaveValue(email);
    await expect(page.getByLabel("Correo de tu membresía")).not.toBeEditable();
    await fill(page, "Nombre", "Ana");
    await fill(page, "Apellido", "Prueba");
    await next(page);
    await fill(page, "Nombre del contacto de emergencia", "Sam Prueba");
    await fill(page, "Teléfono del contacto de emergencia", "+57 300 123 4567");
    await next(page);
    await expect(page.getByRole("button", { name: "Continuar", exact: true })).toBeDisabled();
    for (const checkbox of await page.getByRole("checkbox").all()) {
      await expect(checkbox).not.toBeChecked();
      await checkbox.click();
    }
    await next(page);
    await fill(page, "Nueva contraseña", "Welcome123!");
    await fill(page, "Confirmar contraseña", "Welcome123!");
    await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
    await goal(page);
    assert.equal(calls.filter(([path]) => path.endsWith("/complete")).length, 1);
  });
  console.log("PASS cold start, duplicate event, in-app account setup, legal accepts and goal");

  await scenario({ returning: true }, async (page, calls) => {
    await expect.poll(() => page.evaluate(() => typeof window.__deliverPaidWelcomeLink)).toBe("function");
    await page.waitForLoadState("networkidle");
    await page.evaluate((link) => window.__deliverPaidWelcomeLink(link), invite(token, "en", "https://untrusted.example.invalid"));
    await page.evaluate((link) => window.__deliverPaidWelcomeLink(link), invite(expiredToken));
    await expect(page.getByText("No es posible continuar la activación con este enlace.", { exact: true })).toBeVisible();
    await page.evaluate((link) => window.__deliverPaidWelcomeLink(link), invite(token, "en"));
    await expect(page.getByRole("heading", { name: "You already have an account" })).toBeVisible();
    await expect(page.getByLabel("Membership email")).toHaveValue(email);
    await expect(page.getByLabel("Membership email")).not.toBeEditable();
    await fill(page, "Password", "Welcome123!");
    await page.getByRole("button", { name: "Sign in and continue", exact: true }).click();
    await goal(page, "Your goal");
    assert.deepEqual(calls.filter(([p]) => p.endsWith("/prepare")).map(([, body]) => body.token), [expiredToken, token]);
    await page.reload();
    await goal(page);
  });
  console.log("PASS warm link, untrusted origin, expired link, existing account and signed-in resume");

  await scenario({ launchUrl: invite(), retry: true }, async (page, calls) => {
    await page.getByRole("button", { name: "Reintentar", exact: true }).click();
    await expect(page.getByLabel("Correo de tu membresía")).toHaveValue(email);
    assert.equal(calls.filter(([path]) => path.endsWith("/prepare")).length, 2);
  });
  console.log("PASS connection failure and retry");

  await scenario({ launchUrl: invite(), returning: true, otherAccount: true }, async (page, calls) => {
    const signOut = page.getByRole("button", { name: "Cerrar sesión y continuar", exact: true });
    await expect(signOut).toBeVisible();
    assert.equal(calls.some(([path]) => path.endsWith("/redeem")), false);
    await signOut.click();
    await expect(page.getByLabel("Correo de tu membresía")).not.toBeEditable();
    await fill(page, "Contraseña", "Welcome123!");
    await page.getByRole("button", { name: "Iniciar sesión y continuar", exact: true }).click();
    await goal(page);
    assert.ok(calls.findIndex(([path]) => path === "/api/auth/logout") < calls.findIndex(([path]) => path.endsWith("/redeem")));
  });
  console.log("PASS a different signed-in account must explicitly sign out before membership is linked");
} finally {
  await browser.close();
  if (output) {
    await new Promise((resolve) => server.httpServer.close(resolve));
    await rm(output, { recursive: true, force: true });
  } else {
    await server.close();
  }
}
