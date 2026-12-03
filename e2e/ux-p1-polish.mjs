/**
 * AWA-UX-P1 — correcciones P1/P2 del QA de UX del 02-12-2026.
 *
 * App real (Vite) con API sintética: no toca backend ni datos reales.
 * Cubre a 390 y 320 px, en ES y EN:
 *  - Login: nombre accesible en correo/contraseña y error que distingue
 *    credenciales de red.
 *  - Protocolo: un solo CTA principal (siguiente paso) y nombre accesible por
 *    paso; el aviso de Vita se retira al desplazar el contenido.
 *  - Medicamentos: el titular del resumen cuadra con el anillo (ahora + más tarde).
 *  - Sin overflow horizontal ni errores de página.
 *
 * Uso: COP_E2E_OUTPUT=<dir de evidencia> [COP_E2E_APP_URL=http://127.0.0.1:5190] node e2e/ux-p1-polish.mjs
 */
import { chromium, expect } from "playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const out = process.env.COP_E2E_OUTPUT;
assert(out, "COP_E2E_OUTPUT is required");
await mkdir(out, { recursive: true });
const origin = process.env.COP_E2E_APP_URL ?? "http://127.0.0.1:5190";
assert(
  /^http:\/\/127\.0\.0\.1:\d+$/.test(origin),
  "Only local UI hosts are permitted",
);

const userId = "11111111-1111-4111-8111-111111111111";
const token = `x.${Buffer.from(JSON.stringify({ sub: userId, exp: 4102444800 })).toString("base64url")}.x`;
const timeZone = "America/Bogota";
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(
  new Date(),
);
const at = (time) => new Date(`${localDate}T${time}:00-05:00`).toISOString();
// 7 tomas del día; a las 14:00 hay 4 vencidas y 3 más tarde (escenario del QA).
const doses = [
  "02:00",
  "06:00",
  "08:00",
  "10:00",
  "18:00",
  "21:00",
  "23:00",
].map((time, i) => ({
  id: `dose-${i}`,
  treatmentId: "t1",
  name: "Tratamiento QA",
  status: "pending",
  dosage: 1,
  unit: "mL",
  scheduledAt: at(time),
  timeZone,
  occurredAt: null,
  revision: 0,
}));
const workspace = {
  version: "66666666-6666-4666-8666-666666666666",
  patient: { id: "patient-qa", name: "Paciente QA", mrn: "QA" },
  access: { enabled: true, revision: 1 },
  treatments: [
    {
      id: "t1",
      name: "Tratamiento QA",
      productType: "medication",
      origin: "staff_recorded",
      isRequired: true,
      status: "active",
      dosage: 1,
      unit: "mL",
      route: "oral",
      instructions: null,
      times: ["02:00", "06:00", "08:00", "10:00", "18:00", "21:00", "23:00"],
      timeZone,
      startDate: localDate,
    },
  ],
  doses,
  history: [],
  summary: {
    activeTreatments: 1,
    scheduledDoses: 7,
    takenDoses: 0,
    pendingDoses: 7,
  },
  adherence: { percent: 0, dueDoses: 4, takenDoses: 0, offPlanTakenDoses: 0 },
};

const copy = {
  es: {
    email: "Correo electrónico",
    password: "Contraseña",
    submit: "Ingresar",
    credentials: /^Credenciales inválidas/,
    network:
      "No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.",
    mark: "Marcar como hecho",
    next: "Siguiente",
    exercise: "Ejercicio",
    now: "4 por registrar ahora",
    later: "y 3 más tarde",
  },
  en: {
    email: "Email",
    password: "Password",
    submit: "Sign in",
    credentials: /^The email or password is incorrect\.$/,
    network:
      "We couldn’t connect. Check your internet connection and try again.",
    mark: "Mark as done",
    next: "Next",
    exercise: "Exercise",
    now: "4 to log now",
    later: "and 3 later today",
  },
};

const browser = await chromium.launch();
const results = [];

async function open(lang, width, { loggedIn, login = "credentials" }) {
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    timezoneId: timeZone,
  });
  await context.addInitScript(
    (l) => localStorage.setItem("antares_lang", l),
    lang,
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(new Date(at("14:00")));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Exposición solo en la respuesta interceptada de esta prueba: permite navegar sin router.
  await page.route("**/src/context/AppContext.tsx*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        "return ctx;",
        "window.__uxApp = ctx; return ctx;",
      ),
    });
  });
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname;
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (p === "/api/auth/login") {
      return login === "network"
        ? route.abort("internetdisconnected")
        : reply(
            {
              message:
                "Credenciales inválidas. Te quedan 2 intentos antes de que la cuenta se bloquee 15 minutos.",
            },
            401,
          );
    }
    if (p === "/api/auth/refresh")
      return loggedIn
        ? reply({ accessToken: token, tokenType: "Bearer", expiresIn: 3600 })
        : reply({}, 401);
    if (p === "/api/auth/me")
      return reply({
        id: userId,
        firstName: "Paciente",
        lastName: "QA",
        email: "qa@example.invalid",
        roles: ["Patient"],
        permissions: [],
      });
    if (p === "/api/v1/people/me/protocol-rewards") {
      return reply({
        today: { localDate, steps: {}, bonus: 0, closed: false },
        balance: 910,
        legacyBalance: 0,
        level: 2,
        levelName: "QA",
        streak: 30,
        longestStreak: 30,
        history: [],
      });
    }
    if (p === "/api/v1/me/capabilities") {
      return reply({
        policyVersion: "medications-v1:1",
        modules: {
          medications: {
            enabled: true,
            canView: true,
            canManage: true,
            canManageAccess: false,
            canSnooze: true,
          },
        },
      });
    }
    if (p === "/api/v1/me/medications/version") return reply(workspace.version);
    if (p === "/api/v1/me/medications") return reply(workspace);
    return reply({ message: "Sin datos de prueba" }, 404);
  });
  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(
    () => window.__uxApp && !window.__uxApp.authLoading,
    null,
    { timeout: 60000 },
  );
  return { context, page, errors };
}

// Espera a que termine la transición de pantalla (framer-motion) antes de capturar.
const shot = async (page, name) => {
  await page.waitForFunction(() => [...document.querySelectorAll(".router-page")].every((el) => getComputedStyle(el).opacity === "1"));
  await page.screenshot({ path: path.join(out, `${name}.png`) });
};
const noOverflow = async (page) =>
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
    0,
    "overflow horizontal",
  );

for (const lang of ["es", "en"]) {
  const c = copy[lang];
  for (const width of [390, 320]) {
    // Login: nombres accesibles + error de credenciales y de red.
    for (const login of ["credentials", "network"]) {
      const { context, page, errors } = await open(lang, width, {
        loggedIn: false,
        login,
      });
      const email = page.getByRole("textbox", { name: c.email, exact: true });
      const password = page.getByRole("textbox", { name: c.password, exact: true });
      await email.fill("qa@example.invalid");
      await password.fill("Example123!");
      await page.getByRole("button", { name: c.submit, exact: true }).click();
      const alert = page.locator(".auth-alert");
      if (login === "network") await expect(alert).toHaveText(c.network);
      else await expect(alert).toHaveText(c.credentials);
      await noOverflow(page);
      await shot(page, `login-${login}-${lang}-${width}`);
      assert.deepEqual(errors, []);
      await context.close();
    }

    const { context, page, errors } = await open(lang, width, {
      loggedIn: true,
    });

    // Protocolo: un solo CTA sólido, el del siguiente paso, con nombre propio.
    await page.evaluate(() => window.__uxApp.navigate("protocol"));
    const marks = page.getByRole("button", {
      name: new RegExp(`^${c.mark}: `),
    });
    await expect(marks).toHaveCount(4);
    const solid = await marks.evaluateAll((buttons) =>
      buttons
        .filter((b) => (b.getRootNode().host ?? b.closest("ion-button") ?? b).fill !== "outline")
        .map((b) => b.getAttribute("aria-label")),
    );
    assert.deepEqual(solid, [`${c.mark}: ${c.exercise}`]);
    await expect(
      page.locator('[aria-current="step"]').getByText(c.next, { exact: true }),
    ).toBeVisible();
    await noOverflow(page);
    await shot(page, `protocolo-${lang}-${width}`);
    // El aviso de Vita, si aparece, se retira al desplazar el contenido.
    const nudge = page.locator(".vita-nudge");
    const nudgeShown = await nudge.waitFor({ timeout: 4000 }).then(
      () => true,
      () => false,
    );
    await page
      .locator(".wp-protocol-scroll")
      .evaluate((el) => el.scrollTo(0, 480));
    if (nudgeShown) await expect(nudge).toHaveCount(0);
    await shot(page, `protocolo-scroll-${lang}-${width}`);

    // Medicamentos: anillo 0/7 y titular que cuadra (4 ahora + 3 más tarde).
    await page.evaluate(() => window.__uxApp.navigate("medications"));
    const overview = page.locator(".medications-overview");
    await expect(overview.locator(".medications-progress-ring")).toHaveText(
      "0/7",
    );
    await expect(overview.locator("strong").first()).toHaveText(c.now);
    await expect(overview.locator("small")).toHaveText(c.later);
    await noOverflow(page);
    await shot(page, `medicamentos-${lang}-${width}`);

    // Pantallas diferidas (lazy): cargan su chunk sin errores.
    for (const screen of ["com", "wellness-year", "prof"]) {
      await page.evaluate((id) => window.__uxApp.navigate(id), screen);
      await expect(
        page.locator(".router-page [role=status][aria-label]"),
      ).toHaveCount(0, { timeout: 15000 });
      await noOverflow(page);
    }
    assert.deepEqual(errors, []);
    results.push({ lang, width, nudgeShown, ok: true });
    await context.close();
  }
}

await browser.close();
await writeFile(
  path.join(out, "results.json"),
  `${JSON.stringify(results, null, 2)}\n`,
);
console.log(JSON.stringify(results));
