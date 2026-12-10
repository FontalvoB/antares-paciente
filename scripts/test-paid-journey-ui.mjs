import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect as browserExpect, webkit } from "playwright/test";
import { createServer } from "vite";

const expect = browserExpect.configure({ timeout: 12_000 });
const userId = "11111111-1111-4111-8111-111111111111";
const submissionId = "22222222-2222-4222-8222-222222222222";
const generationId = "33333333-3333-4333-8333-333333333333";
const journey = "/api/v1/wellness/journey";
const pilot = process.argv.includes("--pilot-analytics");
const analytics = "/api/v1/analytics/pilot/events/batch";
const screenshots = process.env.COP_E2E_JOURNEY_SCREENSHOTS;
const pending = {
  submissionId, generationId, status: "pending", attempts: 1,
  exercise: { status: "pending" }, nutrition: { status: "pending" },
  inbox: { status: "pending", items: [] },
};
const exercise = { status: "ready", result: {
  version: "fixture", title: "Ejercicio persistido", items: ["Actividad de muestra"],
} };
const failed = {
  ...pending, status: "failed", exercise, nutrition: { status: "failed" },
  inbox: { status: "ready", items: [] },
};
const ready = {
  ...pending, status: "ready", attempts: 2, exercise,
  nutrition: { status: "ready", result: {
    version: "fixture", title: "Nutrición persistida", items: ["Menú de muestra"],
  } },
  inbox: { status: "ready", items: [{
    id: "welcome", title: "Mensaje persistido", body: "Mensaje de prueba", createdAt: "2026-11-24T12:00:00Z",
  }] },
};

// AWA-110: una sección por pantalla. Pantallas esperadas sin contacto guardado.
const SCREENS = [
  "goal", "data", "contacts-main", "activity", "preferences",
  "parq", "nqs", "terms", "review-plan", "review",
];
// Secciones agrupadas a petición (tus datos, contactos completos, actividad y
// ritmo, cada cuestionario de seguridad completo): donde no caben se desplaza
// el contenido con el pie fijo al alcance, sin recortar textos ni campos.
const TALL = {
  320: new Set(["data", "contacts-main", "activity", "parq", "nqs"]),
  390: new Set(["contacts-main", "parq", "nqs"]),
};
const HEIGHT = { 320: 650, 390: 844 };

async function runJourney(browser, url, width) {
  const context = await browser.newContext({ viewport: { width, height: HEIGHT[width] ?? 780 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    const token = `x.${Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() / 1_000 + 3_600 })).toString("base64url")}.x`;
    const patient = { firstName: "Ana", lastName: "Prueba", email: "paid@example.invalid" };
    let generation = null;
    const submissions = [];
    const retries = [];
    const contactWrites = [];
    const order = [];
    let realMotorPlan = !pilot;
    const sentBatches = [];
    const receivedEvents = new Set();
    let lostPlanResponse = false;
    // AWA-110: el alta deja el perfil sin contacto de emergencia.
    let profile = { patientId: userId, ...patient, emergencyName: "", emergencyPhone: "" };
    await context.addInitScript(() => localStorage.setItem("antares_lang", "es"));
    await context.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const reply = (json, status = 200) => route.fulfill({ json, status });
      if (pilot && path === analytics) {
        const body = request.postDataJSON();
        sentBatches.push(body);
        for (const event of body.events) receivedEvents.add(`${event.eventId}:${event.occurredAt}`);
        // El primer lote con el plan queda guardado en el fixture, pero el cliente no recibe el 204.
        const lost = body.events.some((event) => event.name === "plan_generado") && !lostPlanResponse;
        lostPlanResponse ||= lost;
        return lost
          ? route.fulfill({ status: 503, headers: { "Retry-After": "5" } })
          : route.fulfill({ status: 204 });
      }
      if (path === "/api/auth/refresh") return reply({ accessToken: token, tokenType: "Bearer", expiresIn: 3_600 });
      if (path === "/api/auth/me") return reply({ id: userId, ...patient, roles: [], permissions: [] });
      if (path === "/api/v1/me/patient-profile") {
        if (request.method() === "PUT") {
          const body = request.postDataJSON();
          contactWrites.push(body);
          order.push("contacts");
          profile = { ...profile, ...body };
        }
        return reply(profile);
      }
      if (path === `${journey}/latest`) {
        return generation ? reply(generation) : reply({ code: "no_generation" }, 404);
      }
      if (path === `${journey}/submissions` && request.method() === "POST") {
        submissions.push(request.postDataJSON());
        order.push("submission");
        generation = pilot ? { ...pending, submissionId: submissions.at(-1).submissionId } : pending;
        return reply(generation, 202);
      }
      if (path === `${journey}/generation/${generationId}/retry` && request.method() === "POST") {
        retries.push(request.postDataJSON());
        generation = ready;
        return reply(generation, 202);
      }
      if (path === "/api/v1/people/me/plan") {
        const name = { es: "Movilidad", en: "Mobility" };
        return reply({
          real: realMotorPlan, today: 1, todayLocalDate: "2026-11-24",
          status: { state: "active" }, logStatus: "open", streak: 0,
          exercise: {
            type: "mobility", name, week: 1, level: 1, minutes: 5, deload: false,
            phase: { name, level: 1 }, items: [], nextUnlocks: [],
          },
        });
      }
      return reply({ code: "no_fixture" }, 404);
    });

    const button = (name) => page.getByRole("button", { name, exact: true });
    const heading = (name) => expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    const next = () => button("Continuar").click();
    const field = (name) => page.locator(`ion-input[data-wl-field="${name}"] input`);
    const assertLayout = async () => {
      const size = await page.locator(".journey-scroll").evaluate((node) => ({
        pageFits: document.documentElement.scrollWidth <= window.innerWidth + 1,
        containerFits: node.scrollWidth <= node.clientWidth + 1,
      }));
      assert.deepEqual(size, { pageFits: true, containerFits: true });
    };
    const wizard = page.locator(".wl-wizard--stepped");
    const bar = page.getByRole("progressbar", { name: "Progreso del objetivo" });
    const footerState = () => page.evaluate(() => {
      const view = document.querySelector(".journey-scroll").getBoundingClientRect();
      const footer = document.querySelector(".wl-wizard--stepped .wl-footer").getBoundingClientRect();
      const sos = document.querySelector(".sos-quick-access")?.getBoundingClientRect();
      const clear = (node) => {
        const box = node?.getBoundingClientRect();
        return !box || !sos || box.right <= sos.left || box.bottom <= sos.top || box.top >= sos.bottom;
      };
      return {
        footerInView: footer.top >= view.top && footer.bottom <= view.bottom + 1,
        clearOfSos: clear(document.querySelector(".wl-wizard--stepped .wl-footer .cta-pill"))
          && clear(document.querySelector(".wl-wizard--stepped .wl-footer .wl-back")),
      };
    });
    const screen = async (key, title) => {
      await expect(wizard).toHaveAttribute("data-screen", key, { timeout: 15_000 });
      const main = page.getByRole("heading", { level: 1, name: title, exact: true });
      await expect(main).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      // Progreso exacto: posición de la pantalla entre todas las del recorrido.
      const number = SCREENS.indexOf(key) + 1;
      await expect(bar).toHaveAttribute("aria-valuenow", String(number));
      await expect(bar).toHaveAttribute("aria-valuemax", String(SCREENS.length));
      await expect(page.getByText(`Paso ${number} de ${SCREENS.length}`, { exact: true })).toBeVisible();
      await expect(main).toHaveCSS("outline-style", "none");
      await assertLayout();
      // Pie siempre al alcance y sin quedar debajo del SOS rápido.
      const fit = await page.evaluate(() => {
        const scroller = document.querySelector(".journey-scroll");
        const rect = (node) => node?.getBoundingClientRect();
        const footer = rect(document.querySelector(".wl-wizard--stepped .wl-footer"));
        const cta = rect(document.querySelector(".wl-wizard--stepped .wl-footer .cta-pill"));
        const back = rect(document.querySelector(".wl-wizard--stepped .wl-footer .wl-back"));
        const sos = rect(document.querySelector(".sos-quick-access"));
        const view = rect(scroller);
        const clear = (box) => !box || !sos || box.right <= sos.left || box.bottom <= sos.top || box.top >= sos.bottom;
        // Se mide la tarjeta del cuestionario: lo que la página añade debajo
        // (p. ej. el consentimiento opcional del piloto) no cuenta como su contenido.
        const card = rect(document.querySelector(".wl-wizard--stepped"));
        return {
          overflow: Math.round(card.bottom + scroller.scrollTop - view.bottom),
          footerInView: footer.top >= view.top && footer.bottom <= view.bottom + 1,
          clearOfSos: clear(cta) && clear(back),
          // Un error visible añade una línea: se admite desplazar, nunca tapar el pie.
          error: Boolean(document.querySelector(".wl-wizard--stepped > .wl-note-danger")),
        };
      });
      assert.ok(fit.footerInView, `${key}: Volver y Continuar visibles`);
      assert.ok(fit.clearOfSos, `${key}: Continuar no queda debajo del SOS`);
      if (!fit.error && !TALL[width]?.has(key)) assert.ok(fit.overflow <= 1, `${key} cabe sin desplazar (${fit.overflow}px)`);
      if (screenshots) {
        await page.screenshot({ path: join(screenshots, `${browser.browserType().name()}-${width}-${String(number).padStart(2, "0")}-${key}.png`), animations: "disabled" });
      }
    };
    const spacing = async (names) => {
      for (const name of names) {
        const box = await field(name).evaluate((input) => {
          const host = input.closest("ion-input");
          const label = host.querySelector(".label-text-wrapper").getBoundingClientRect();
          const box = input.closest(".native-wrapper").getBoundingClientRect();
          const hint = host.querySelector(".input-bottom");
          return {
            labelGap: Math.round(box.top - label.bottom),
            height: Math.round(box.height),
            hintGap: hint ? Math.round(hint.getBoundingClientRect().top - box.bottom) : null,
            hintBorder: hint ? getComputedStyle(hint).borderTopWidth : null,
          };
        });
        assert.equal(box.labelGap, 7);
        assert.equal(box.height, 48);
        if (box.hintGap !== null) {
          assert.equal(box.hintGap, 6);
          assert.equal(box.hintBorder, "0px");
        }
      }
    };
    const noPlaceholders = () => expect(page.locator(".wl-content ion-input[data-wl-field] input[placeholder]:not([placeholder=''])")).toHaveCount(0);

    const section = (name) => page.getByRole("region", { name, exact: true });
    await page.goto(url);
    await expect(wizard).toHaveAttribute("data-screen", "goal", { timeout: 15_000 });
    // Con el aviso de Vita visible el área se encoge, pero el pie sigue al alcance.
    assert.deepEqual(await footerState(), { footerInView: true, clearOfSos: true });
    // El aviso de Vita es transitorio y encoge el área un momento: no cuenta para el ajuste.
    const nudge = await page.addStyleTag({ content: ".patient-footer > .vita-nudge { display: none !important; }" });
    await screen("goal", "Tu objetivo");
    await expect(button("Volver")).toHaveCount(0);
    // La membresía ofrece las tres metas (ver WellnessJourneyPage.goals.test.tsx).
    for (const goal of ["Bajar de peso", "Subir masa muscular", "Definir"]) await expect(button(goal)).toBeVisible();
    // Cada pantalla valida solo lo suyo.
    await next();
    await expect(page.getByRole("alert")).toHaveText("Selecciona tu objetivo.");
    await screen("goal", "Tu objetivo");
    await button("Bajar de peso").click();
    await next();

    // Tus datos en una sola pantalla: nombre, sexo, edad y las cuatro medidas.
    await screen("data", "Tus datos");
    await noPlaceholders();
    await expect(field("name")).toHaveValue("Ana Prueba");
    await expect(page.locator(".wl-adult-note")).toHaveCount(0);
    await expect(field("age")).toHaveAccessibleDescription("Años completos · 18+");
    await expect(field("heightCm")).toHaveValue("");
    await expect(field("heightCm")).toHaveAccessibleDescription("1,65 m = 165 cm");
    // Un nombre largo cabe completo en su fila.
    await field("name").fill("Mauricio Olop Olop");
    assert.ok(await field("name").evaluate((input) => input.scrollWidth <= input.clientWidth), "el nombre no se recorta");
    await field("name").fill("Ana Prueba");
    // Validación en el orden visible: sin sexo, el error lleva a ese control.
    const stepError = page.locator(".wl-wizard--stepped > .wl-note-danger[role=alert]");
    await next();
    await expect(stepError).toHaveText("Indica tu sexo para calcular el gasto energético.");
    await button("Femenino").click();
    await field("age").fill("17");
    await next();
    await expect(stepError).toHaveText("Esta versión es para mayores de 18 años.");
    await expect(field("age")).toBeFocused();
    await field("age").fill("35");
    await button("Cambiar idioma a English").click();
    await heading("Your data");
    await expect(field("heightCm")).toHaveAccessibleName("Height (in)");
    await expect(field("age")).toHaveAccessibleDescription("Whole years · 18+");
    await button("Switch language to Español").click();
    await expect(field("heightCm")).toHaveAccessibleDescription("1,65 m = 165 cm");
    for (const [name, value] of Object.entries({ heightCm: 165, weightKg: 74 })) await field(name).fill(String(value));
    await spacing(["name", "age", "heightCm", "weightKg", "waistCm", "targetWeightKg"]);
    // Teclado abierto (WKWebView reduce el viewport visual): el campo enfocado queda sobre el pie.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", { configurable: true, value: 300 });
      window.visualViewport.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator("html")).toHaveClass(/kb-open/);
    await field("targetWeightKg").focus();
    await expect.poll(() => field("targetWeightKg").evaluate((input) => {
      const box = input.closest(".native-wrapper").getBoundingClientRect();
      return box.bottom <= document.querySelector(".wl-wizard--stepped .wl-footer").getBoundingClientRect().top;
    })).toBe(true);
    assert.equal((await footerState()).footerInView, true);
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", { configurable: true, value: window.innerHeight });
      window.visualViewport.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator("html")).not.toHaveClass(/kb-open/);
    await field("targetWeightKg").blur();
    await field("waistCm").fill("88");
    // Simula «Continuar» después de que cambió el control, antes de que llegue el evento de Ionic.
    await field("targetWeightKg").evaluate((input) => {
      input.value = "68";
      [...document.querySelectorAll("ion-button")].find((node) => node.textContent.trim() === "Continuar").click();
    });

    // Contactos: toda la sección en una pantalla, el principal completo y el opcional.
    await screen("contacts-main", "Contactos de emergencia");
    const contacts = section("Contactos de emergencia");
    const contactInput = (id) => contacts.locator(`ion-input[id$="${id}"] input`).first();
    await expect(contacts.getByText("Obligatorio", { exact: true })).toBeVisible();
    for (const name of ["Nombre *", "Parentesco (opcional)", "Celular *", "Correo (opcional)"]) {
      await expect(contacts.getByText(name, { exact: true }).first()).toBeAttached();
    }
    await expect(contacts.locator("ion-select.emergency-contact-country").first()).toBeAttached();
    await expect(button("Añadir contacto opcional")).toBeAttached();
    await expect(page.locator('.wl-wizard--stepped[data-screen^="contacts-"]')).toHaveCount(1);
    await next();
    await expect(contacts.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("El contacto principal requiere nombre y teléfono.");
    await expect(contactInput("-name")).toBeFocused();
    await contactInput("-name").fill("Luis Prueba");
    await next();
    await expect(contactInput("-cel")).toBeFocused();
    await contactInput("-cel").fill("3001234567");
    // El contacto opcional se despliega en la misma pantalla.
    await button("Añadir contacto opcional").click();
    await expect(contacts.getByText("Opcional", { exact: true })).toBeVisible();
    await expect(contactInput("2-name")).toBeFocused();
    await expect(wizard).toHaveAttribute("data-screen", "contacts-main");
    assert.equal((await footerState()).footerInView, true);
    await contactInput("2-name").fill("Eva Prueba");
    await next();
    await expect(contacts.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Completa el nombre y el teléfono del segundo contacto o déjalo vacío.");
    await expect(contactInput("2-cel")).toBeFocused();
    await contactInput("2-name").fill("");
    await next();

    // Nivel de actividad y ritmo en la misma pantalla.
    await screen("activity", "Actividad y ritmo");
    await expect(page.getByText("Ritmo del plan", { exact: true })).toBeAttached();
    // Volver conserva lo escrito en los contactos.
    await button("Volver").click();
    await screen("contacts-main", "Contactos de emergencia");
    await expect(contactInput("-name")).toHaveValue("Luis Prueba");
    await expect(contactInput("-cel")).toHaveValue("3001234567");
    await next();
    await screen("activity", "Actividad y ritmo");
    await page.locator(".wl-option").filter({ hasText: "Ligero" }).click();
    await next();
    await screen("preferences", "Preferencias de alimentación");
    await next();
    // Cada cuestionario de seguridad completo en su pantalla.
    for (const [key, title, count] of [["parq", "Seguridad del ejercicio", 7], ["nqs", "Seguridad de la nutrición", 6]]) {
      await screen(key, title);
      const questions = page.locator(".wl-question");
      await expect(questions).toHaveCount(count);
      await expect(page.getByText(`0 de ${count} respondidas`, { exact: true })).toBeVisible();
      // Lista con aire: 10–12px entre tarjetas, 8–10px entre la pregunta y Sí/No.
      const gaps = await page.evaluate(() => {
        const cards = [...document.querySelectorAll(".wl-question")];
        const boxes = cards.map((card) => card.getBoundingClientRect());
        const count = document.querySelector(".wl-safety-count").getBoundingClientRect();
        return {
          count: Math.round(boxes[0].top - count.bottom),
          cards: boxes.slice(1).map((box, index) => Math.round(box.top - boxes[index].bottom)),
          prompts: cards.map((card) => Math.round(card.querySelector(".wl-answer-row").getBoundingClientRect().top
            - card.querySelector("legend").getBoundingClientRect().bottom)),
        };
      });
      console.log(`${key} ${width}px: separación ${JSON.stringify(gaps)}`);
      assert.ok(gaps.count >= 10, `${key}: aire bajo el conteo (${gaps.count}px)`);
      for (const gap of gaps.cards) assert.ok(gap >= 10 && gap <= 12, `${key}: separación entre tarjetas ${gap}px`);
      for (const gap of gaps.prompts) assert.ok(gap >= 8 && gap <= 10, `${key}: pregunta a Sí/No ${gap}px`);
      await next();
      await expect(page.getByRole("alert")).toHaveText(`Responde todas las preguntas de ${key === "parq" ? "seguridad del ejercicio" : "seguridad de la nutrición"}.`);
      await expect(questions.first().getByRole("button", { name: "Sí", exact: true })).toBeFocused();
      for (let index = 0; index < count; index++) await questions.nth(index).getByRole("button", { name: "No", exact: true }).click();
      await expect(page.getByText(`${count} de ${count} respondidas`, { exact: true })).toBeVisible();
      await next();
    }
    await screen("terms", "Términos y aviso de bienestar");
    await next();
    await expect(page.getByRole("alert")).toHaveText("Falta aceptar los términos y el aviso de bienestar.");
    assert.equal(submissions.length, 0);
    await page.locator('ion-checkbox[data-wl-field="terms"]').evaluate((checkbox) => {
      checkbox.checked = true;
      [...document.querySelectorAll("ion-button")].find((node) => node.textContent.trim() === "Continuar").click();
    });
    await screen("review-plan", "Revisa tus elecciones");
    await expect(page.getByText("Bajar de peso", { exact: true })).toBeVisible();
    await next();
    await screen("review", "Revisa tus elecciones");
    await expect(page.getByText("35", { exact: true })).toBeVisible();
    await nudge.evaluate((node) => node.remove());
    assert.equal(contactWrites.length, 0);

    if (pilot) {
      const optIn = page.getByRole("checkbox", { name: "Acepto compartir avisos de uso de la app para medir el piloto." });
      await expect(optIn).not.toBeChecked();
      await optIn.click();
      await expect(optIn).toBeChecked();
    }
    await button("Generar mi plan").click();
    if (pilot) {
      await expect(page.getByText("Estamos preparando tu plan")).toBeVisible();
      generation = { ...ready, submissionId: submissions[0].submissionId };
      await heading("Consultando tu plan…");
      // El registro y el objetivo aceptados por el servidor se miden aunque el plan aún no sea canónico.
      // El inicio del registro se guardó al abrir el cuestionario y sale solo tras aceptar en el paso 3.
      const sentNames = () => sentBatches.flatMap((batch) => batch.events.map((event) => event.name)).sort();
      await expect.poll(sentNames).toEqual(["objetivo_elegido", "registro_completado", "registro_iniciado"]);
      const [started] = sentBatches.flatMap((batch) => batch.events).filter((event) => event.name === "registro_iniciado");
      const [completed] = sentBatches.flatMap((batch) => batch.events).filter((event) => event.name === "registro_completado");
      assert.ok(Date.parse(started.occurredAt) <= Date.parse(completed.occurredAt));
      const planBatches = () => sentBatches.filter((batch) => batch.events.some((event) => event.name === "plan_generado"));
      assert.equal(planBatches().length, 0, "un trabajo listo sin plan canónico no se mide");
      realMotorPlan = true;
      await expect(page.locator(".hm2-today-ready")).toBeVisible();
      await heading("Tu plan y tu bandeja están listos");
      await expect.poll(() => planBatches().length).toBe(1);
      await context.setOffline(true);
      const queued = () => page.evaluate(() => {
        const key = Object.keys(localStorage).find((key) => key.startsWith("antares.pilot-analytics.v1."));
        const state = JSON.parse(localStorage.getItem(key) ?? "{}");
        return { count: state.events?.length, retryAt: state.retryAt };
      });
      await expect.poll(async () => (await queued()).retryAt).toBeGreaterThan(0);
      assert.equal((await queued()).count, 1);
      await context.setOffline(false);
      await page.reload();
      await expect.poll(() => planBatches().length).toBe(2);
      await expect.poll(async () => (await queued()).count).toBe(0);
      assert.deepEqual(planBatches()[1], planBatches()[0]);
      for (const batch of sentBatches) assert.deepEqual(Object.keys(batch), ["events"]);
      // Cuatro hechos lógicos, cada uno con una sola identidad aunque el plan se reenviara.
      assert.equal(receivedEvents.size, 4);
      for (const event of sentBatches.flatMap((batch) => batch.events)) {
        assert.deepEqual(Object.keys(event).sort(), ["eventId", "name", "occurredAt"]);
        assert.notEqual(event.eventId, submissions[0].submissionId);
      }
      return;
    }
    const goTo = async (name) => {
      await button("Más opciones").click();
      await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name, exact: true }).click();
    };
    await heading("¡Hola, Ana!");
    await expect(page.getByText("Estamos preparando tu plan")).toBeVisible();
    generation = failed;
    await expect(button("Reintentar")).toBeVisible();
    await expect(page.getByText("No pudimos preparar tu plan de nutrición")).toBeVisible();
    await button("Reintentar").click();
    await heading("Tu plan y tu bandeja están listos");
    await button("Bandeja").click();
    await heading("Bandeja");
    await expect(page.getByText("Mensaje persistido")).toBeVisible();
    await button("Cerrar").click();
    await page.getByRole("region", { name: "Tu Plan de Bienestar" }).getByRole("button", { name: "Nutrición", exact: true }).click();
    await heading("Dieta de hoy");
    await goTo("Ejercicio");
    // La sesión de prueba aún no ha aceptado el consentimiento del módulo.
    await page.getByRole("checkbox", { name: "Acepto el uso de mis datos sensibles para mi plan de bienestar." }).click();
    await button("Continuar").click();
    await heading("Antes de empezar");
    await goTo("Inicio");
    await heading("¡Hola, Ana!");

    await page.reload();
    // Tras recargar solo queda el aviso de estado; la tarjeta es para quien vio la preparación.
    await expect(page.getByText("Tu plan y tu bandeja están listos", { exact: true })).toBeVisible();
    await button("Bandeja").click();
    await expect(page.getByText("Mensaje persistido")).toBeVisible();
    await button("Cerrar").click();
    assert.equal(submissions.length, 1);
    // Solo contactos y antes del cuestionario: sin aseguradora ni clearInsurer.
    assert.deepEqual(contactWrites, [{
      emergencyName: "Luis Prueba", emergencyRelationship: "", emergencyPhone: "+573001234567", emergencyEmail: "",
      secondaryEmergencyContact: { name: "", relationship: "", phone: "", email: "" },
    }]);
    assert.deepEqual(order, ["contacts", "submission"]);
    assert.match(submissions[0].submissionId, /^[0-9a-f-]{36}$/i);
    assert.equal(submissions[0].draft.goal, "bajar");
    assert.equal(submissions[0].draft.targetWeightKg, 68);
    assert.deepEqual(submissions[0].draft.parq, Array(7).fill(0));
    assert.ok(submissions[0].draft.terms?.acceptedAt);
    assert.deepEqual(retries, [{ expectedAttempts: 1 }]);
    await button("Más opciones").click();
    await button("Cambiar idioma a English").click();
    await page.keyboard.press("Escape");
    await heading("Hi, Ana!");
    await button("Inbox").click();
    await heading("Inbox");
  } catch (error) {
    const snapshot = await page.locator("body").ariaSnapshot({ timeout: 2_000 }).catch(() => "");
    if (snapshot) console.error(snapshot);
    throw error;
  } finally {
    await context.close();
  }
}

// El servidor sirve la app real. Todas las peticiones a la API están simuladas.
// El muro de consentimiento se abre en desarrollo (AWA-191); el recorrido valida el de producción.
Object.assign(process.env, { VITE_WELLNESS_JOURNEY_DEMO: "true", VITE_GATEWAY_BASE_URL: "http://127.0.0.1:1", VITE_WELLNESS_CONSENT_GATE: "on" });
if (pilot) process.env.VITE_PILOT_ANALYTICS = "true";
if (screenshots) await mkdir(screenshots, { recursive: true });
const cacheDir = await mkdtemp(join(tmpdir(), "antares-journey-e2e-"));
let server;
try {
  server = await createServer({ cacheDir, server: { host: "127.0.0.1", port: 0 } });
  await server.listen();
  const url = new URL("/?wellnessJourney=1", server.resolvedUrls.local[0]).href;
  for (const type of process.argv.includes("--webkit") ? [webkit] : [chromium]) {
    const browser = await type.launch(process.argv.includes("--chrome") ? { channel: "chrome" } : {});
    try {
      for (const width of [320, 390]) {
        await runJourney(browser, url, width);
        console.log(`${type.name()} ${width}px: ${pilot
          ? "opt-in, plan canónico, cola offline, recarga y deduplicación verificados"
          : "cuestionario, recarga, reintento e idiomas verificados"}`);
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server?.close();
  await rm(cacheDir, { recursive: true, force: true });
}
