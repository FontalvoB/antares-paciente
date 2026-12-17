import { expect, test } from "playwright/test";
import { copy, installFixture } from "./fixtures/kan173.mjs";

const scenarios = [
  {
    lang: "es",
    locale: "es-CO",
    timeZoneId: "America/Bogota",
    midnight: "2026-11-30T05:00:00Z",
  },
  {
    lang: "en",
    locale: "en-US",
    timeZoneId: "Europe/Madrid",
    midnight: "2026-11-29T23:00:00Z",
  },
];

// Inicio (AWA-210) ya no tiene el menú de cabecera: Perfil se abre desde la barra
// inferior y el resto de destinos desde la hoja "Ver todo".
async function homeProfile(page, t) {
  await page
    .getByRole("navigation", { name: t("Secciones"), exact: true })
    .getByRole("button", { name: t("Perfil"), exact: true })
    .click();
}

async function homeExplore(page, t, label) {
  await page.locator("[data-explore-all]").click();
  const sheet = page.locator("ion-modal.hm2-explore-sheet");
  await sheet
    .getByRole("button", { name: new RegExp("^" + t(label)) })
    .first()
    .click();
}

function controls(page, t) {
  const by = (role, label) =>
    page.getByRole(role, { name: t(label), exact: true });
  return {
    by,
    button: (label) => by("button", label),
    heading: (label) => by("heading", label),
    advance: () => by("button", "Continuar").click(),
    // Volver: si la pantalla conserva su botón nombrado, se usa; si ya depende
    // de la barra común (aw-ux-base), se pulsa el chevron del shell.
    back: async (label) => {
      const named = page.getByRole("button", { name: t(label), exact: true });
      if (await named.count()) return named.first().click();
      return page.locator(".ui-back").first().click();
    },
    text: (label, params) => page.getByText(t(label, params), { exact: true }),
  };
}

async function setUp(page, baseURL, scenario, activation = false) {
  const { lang, timeZoneId, midnight } = scenario;
  await page.clock.setFixedTime(new Date(Date.parse(midnight) - 60_000));
  const fixture = await installFixture(page.context(), baseURL, lang, {
    activation,
    timeZoneId,
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  return fixture;
}

test("AWA-210 mantiene la escala de Inicio en iPhone ancho y compacto", async ({ page, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setUp(page, baseURL, scenarios[0]);
  await expect(page.locator(".hm2-screen")).toBeVisible();

  const tile = page.locator("[data-quick]").first();
  const rail = page.locator(".hm2-rail-card").first();
  const dockOrb = page.locator(".hm2-dock-vita");
  await expect(tile).toBeVisible();
  await expect(rail).toBeVisible();
  await expect(dockOrb).toBeVisible();
  await expect(page.locator(".hm2-screen .vita-pearl")).toHaveCount(0);
  await expect(dockOrb).toHaveCount(1);
  await expect(dockOrb.locator(".vita-orb-ai-label")).toHaveText("IA");
  expect(await tile.evaluate((el) => el.offsetHeight)).toBeGreaterThanOrEqual(44);
  expect(await rail.evaluate((el) => el.offsetHeight)).toBeGreaterThanOrEqual(195);
  expect(await dockOrb.evaluate((el) => el.offsetWidth)).toBeGreaterThanOrEqual(70);

  await page.screenshot({ path: testInfo.outputPath("home-430.png"), animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 650 });
  // R8 (053952f2): el orbe conserva su área táctil de 88 pt también en pantalla compacta.
  await expect.poll(async () => (await dockOrb.boundingBox()).width).toBeCloseTo(88);
  // HOME-EXPLORA: Para ahora queda con el plan; los accesos son casillas de la rejilla de Explora.
  await expect(page.getByRole("region", { name: "Para ahora" }).locator("[data-quick]")).toHaveCount(0);
  const actions = page.getByRole("region", { name: "Explora" }).getByRole("list", { name: "Módulos para explorar" });
  const tiles = actions.getByRole("listitem");
  await expect(tiles).toHaveCount(12);
  await expect(tiles.nth(0)).toContainText("Conectar dispositivo");
  await expect(tiles.nth(5)).toContainText("Salud");
  await expect(tiles.nth(6)).toContainText("Síntomas");
  await expect(tiles.nth(7)).toContainText(/Suplementos|Producto|Comida/);
  await expect(tiles.nth(8)).toContainText("Acelerar");
  // Nombres completos: ninguno se sale de su columna (pueden ocupar dos líneas, nunca con «…»).
  for (const label of await actions.locator(".hm2-module-label").all()) {
    expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  for (const item of await tiles.all()) {
    const target = await item.getByRole("button").boundingBox();
    expect(target.width).toBeGreaterThanOrEqual(44);
    expect(target.height).toBeGreaterThanOrEqual(44);
  }
  // Tres columnas sin desplazamiento horizontal.
  const compact = await actions.evaluate((list) => ({
    width: list.clientWidth,
    content: list.scrollWidth,
    columns: getComputedStyle(list).gridTemplateColumns.split(" ").length,
    page: document.documentElement.scrollWidth,
  }));
  expect(compact.width).toBeLessThanOrEqual(320);
  expect(compact.content).toBeLessThanOrEqual(compact.width + 1);
  expect(compact.columns).toBe(3);
  expect(compact.page).toBeLessThanOrEqual(320);
  await actions.scrollIntoViewIfNeeded();
  for (const item of await tiles.all()) {
    await item.scrollIntoViewIfNeeded();
    await expect(item).toBeInViewport({ ratio: 0.98 });
  }
});

async function activate(page, ui, lang, { checkTerms = false } = {}) {
  const { button, by, heading } = ui;
  const t = copy(lang);
  await expect(button("Abrir SOS de emergencia")).toHaveCount(0);
  await button("Activa tu cuenta").click();
  await expect(by("form", "Activa tu cuenta")).toBeVisible({ timeout: 15_000 });
  await by("form", "Activa tu cuenta")
    .locator("input[type=email]")
    .fill("qa@example.invalid");
  await button("Continuar").click();
  await expect(heading("Crea tu cuenta")).toBeFocused();
  const signup = by("form", "Crea tu cuenta");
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
  await button("Crear cuenta").click();
  // AWA-110: la cuenta nueva entra sola y ve los dos documentos en una pantalla.
  const documents = ["QA Terms", "QA Privacy"].map((title) => page.getByRole("region", { name: title, exact: true }));
  for (const document of documents) await expect(document).toBeVisible();
  for (const document of documents) {
    if (checkTerms) {
      await expect(button("Aceptar y continuar")).toBeDisabled();
      await expect(heading("Tu objetivo")).toHaveCount(0);
    }
    await document.getByRole("checkbox", { name: t("He leído y acepto el documento mostrado."), exact: true }).click();
  }
  await button("Aceptar y continuar").click();
  // El cuestionario se monta tras leer el perfil: margen para el servidor de desarrollo con varios workers.
  await expect(page.getByRole("heading", { level: 1, name: t("Tu objetivo"), exact: true })).toBeVisible({ timeout: 15_000 });
}

async function objective(page, ui, lang, { checkGates = false } = {}) {
  const { button, text } = ui;
  // El aviso transitorio de Vita puede superponerse al pie del cuestionario.
  const advance = () => button("Continuar").press("Enter");
  const t = copy(lang);
  // AWA-110: una pregunta o un grupo corto por pantalla. Cada pantalla se
  // identifica por data-screen y el progreso cuenta pantallas.
  const wizard = page.locator(".wl-wizard--stepped");
  const bar = page.getByRole("progressbar", { name: t("Progreso del objetivo"), exact: true });
  const at = async (key, title) => {
    await expect(wizard).toHaveAttribute("data-screen", key, { timeout: 10_000 });
    if (title) await expect(page.getByRole("heading", { level: 1, name: t(title), exact: true })).toBeVisible();
  };
  const field = (name) =>
    page.locator(`ion-input[data-wl-field="${name}"] input`);
  const values =
    lang === "en"
      ? { heightCm: 65, weightKg: 159, waistCm: 32, targetWeightKg: 143 }
      : { heightCm: 165, weightKg: 72, waistCm: 82, targetWeightKg: 65 };

  await at("goal", "Tu objetivo");
  await expect(bar).toHaveAttribute("aria-valuenow", "1");
  if (checkGates) {
    await advance();
    await expect(text("Selecciona tu objetivo.")).toBeVisible();
    await at("goal");
  }
  await button("Bajar de peso").click();
  await advance();

  // Tus datos en una sola pantalla: nombre, sexo, edad y las cuatro medidas.
  await at("data", "Tus datos");
  await field("name").fill("Ana");
  await button("Femenino").click();
  await field("age").fill(checkGates ? "17" : "34");
  if (checkGates) {
    await advance();
    await expect(
      text("Esta versión es para mayores de 18 años."),
    ).toBeVisible();
    await expect(field("age")).toBeFocused();
    await at("data");
    await field("age").fill("34");
  }
  await field("heightCm").fill(String(values.heightCm));
  await field("weightKg").fill(checkGates ? (lang === "en" ? "105" : "48") : String(values.weightKg));
  if (checkGates) {
    await expect(text("Con tu IMC actual no se recomienda un objetivo de bajar o definir. Elige subir masa muscular o consulta a un profesional.")).toBeVisible();
  }
  await field("waistCm").fill(String(values.waistCm));
  await field("targetWeightKg").fill(String(values.targetWeightKg));
  await advance();

  // Contactos de emergencia en una sola pantalla: el principal completo y el opcional.
  const contacts = page.getByRole("region", { name: t("Contactos de emergencia"), exact: true });
  await at("contacts-main", "Contactos de emergencia");
  await expect(contacts.getByText(t("Obligatorio"), { exact: true })).toBeVisible();
  for (const id of ["-name", "-relationship", "-cel", "-mail"]) await expect(contacts.locator(`[id$="${id}"]`).first()).toBeAttached();
  await expect(button("Añadir contacto opcional")).toBeAttached();
  if (checkGates) {
    await advance();
    await expect(contacts.getByRole("alert").filter({ hasText: /\S/ })).toHaveText(t("El contacto principal requiere nombre y teléfono."));
    await at("contacts-main");
  }
  await contacts.locator('ion-input[id$="-name"] input').first().fill("Luis QA");
  if (checkGates) {
    // Falta el celular: el foco va a ese campo.
    await advance();
    await expect(contacts.locator('ion-input[id$="-cel"] input').first()).toBeFocused();
  }
  await contacts.locator('ion-input[id$="-cel"] input').first().fill("3001234567");
  await advance();

  // Nivel de actividad y ritmo en la misma pantalla.
  await at("activity", "Actividad y ritmo");
  await page.locator(".wl-option").filter({ hasText: t("Ligero") }).click();
  await expect(text(t("Ritmo del plan"))).toBeVisible();
  await advance();
  await at("preferences", "Preferencias de alimentación");
  await advance();

  const screenings = [
    [
      "parq",
      "Seguridad del ejercicio",
      7,
      "Marcaste una respuesta de seguridad del ejercicio. Consulta primero a tu profesional de la salud y confírmalo para continuar.",
    ],
    [
      "nqs",
      "Seguridad de la nutrición",
      6,
      "Marcaste una respuesta de seguridad de la nutrición. Consulta primero a un profesional y confírmalo para continuar.",
    ],
  ];
  for (const [key, title, count, hold] of screenings) {
    await at(key, title);
    const questions = page.locator(".wl-question");
    await expect(questions).toHaveCount(count);
    await expect(text("{count} de {total} respondidas", { count: 0, total: count })).toBeVisible();
    for (let index = 0; index < count; index++) {
      await questions.nth(index).getByRole("button", {
        name: t(checkGates && index === 0 ? "Sí" : "No"),
        exact: true,
      }).click();
    }
    await expect(text("{count} de {total} respondidas", { count, total: count })).toBeVisible();
    if (checkGates) {
      // La confirmación profesional se muestra dentro del mismo cuestionario.
      await advance();
      await expect(text(hold)).toBeVisible();
      await at(key);
      const confirmation = wizard.locator(`ion-checkbox[data-wl-field="${key === "parq" ? "doctorConfirmed" : "nutritionistConfirmed"}"]`);
      await expect(confirmation).toBeVisible();
      await expect(questions.first().getByRole("button", { name: t("Sí"), exact: true })).toHaveAttribute("aria-pressed", "true");
      await questions.first().getByRole("button", { name: t("No"), exact: true }).click();
      await expect(confirmation).toHaveCount(0);
    }
    await advance();
  }

  await at("terms", "Términos y aviso de bienestar");
  const terms = page.locator('ion-checkbox[data-wl-field="terms"]');
  if (checkGates) {
    await advance();
    await expect(
      text("Falta aceptar los términos y el aviso de bienestar."),
    ).toBeVisible();
    await expect(button("Generar mi plan")).toHaveCount(0);
  }
  await terms.click();
  await advance();
  await at("review-plan", "Revisa tus elecciones");
  await advance();
  await at("review", "Revisa tus elecciones");
  await expect(bar).toHaveAttribute("aria-valuenow", await bar.getAttribute("aria-valuemax"));
}

async function cancelSOS(page, ui) {
  const { by } = ui;
  await page
    .getByRole("button", {
      name: /^(SOS|Abrir SOS de emergencia|Open emergency SOS)$/,
    })
    .first()
    .click();
  const dialog = by("dialog", "Asistencia de emergencia SOS");
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button")
    .and(ui.button("Cancelar SOS"))
    .first()
    .click();
  await expect(dialog).toBeHidden();
}

async function textContrast(textLocator) {
  return textLocator.evaluate((text) => {
    const parse = (rgb) => {
      const m = rgb.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
      if (!m) throw new Error("Se esperaba un color RGB: " + rgb);
      return {
        rgb: [Number(m[1]), Number(m[2]), Number(m[3])],
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    };
    // El diseno pinta vidrio translucido: se componen las capas desde el
    // texto hacia arriba hasta obtener un fondo opaco real (composicion alfa).
    const composite = (node) => {
      let base = { rgb: [255, 255, 255], a: 1 };
      const layers = [];
      for (let el = node; el; el = el.parentElement) {
        const c = parse(getComputedStyle(el).backgroundColor);
        if (c.a > 0) layers.push(c);
        if (c.a === 1) break;
      }
      for (const layer of layers.reverse()) {
        base = {
          rgb: layer.rgb.map((v, i) =>
            Math.round(layer.a * v + (1 - layer.a) * base.rgb[i]),
          ),
          a: 1,
        };
      }
      return base;
    };
    const luminance = (rgb) =>
      rgb.reduce((total, value, index) => {
        const srgb = Number(value) / 255;
        const linear =
          srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
        return total + linear * [0.2126, 0.7152, 0.0722][index];
      }, 0);
    const fg = parse(getComputedStyle(text).color);
    const bg = composite(text.closest("form"));
    const levels = [luminance(fg.rgb), luminance(bg.rgb)];
    return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
  });
}

test("la zona segura reserva sitio para Vita y el teclado en un teléfono pequeño", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setUp(page, baseURL, scenarios[0]);
  await page.addStyleTag({
    content: ":root { --app-safe-top: 44px; --app-safe-bottom: 20px; }",
  });
  // En Inicio la barra inferior (con la perla de Vita) ocupa el lugar del composer.
  const dock = page.getByRole("navigation", {
    name: "Secciones",
    exact: true,
  });
  await expect(dock).toBeVisible();
  const safe = await page.locator(".app-safe-viewport").boundingBox();
  expect(safe.y).toBeGreaterThanOrEqual(44);
  await expect
    .poll(async () => {
      const box = await dock.boundingBox();
      return box ? box.y + box.height : Infinity;
    })
    .toBeLessThanOrEqual(548);
  // Contrato del shell (Fase 2 · paso 1): en las pantallas raíz el dock
  // sustituye al compositor de Vita y el scroll reserva --ui-dock-space.
  await homeProfile(page, (label) => label);
  await expect(dock).toBeVisible();
  await expect(page.locator(".patient-footer form")).toHaveCount(0);
  await expect
    .poll(async () => {
      const box = await dock.boundingBox();
      return box ? box.y + box.height : Infinity;
    })
    .toBeLessThanOrEqual(548);
  // Contrato del shell (772a94d0): el pie con el dock es un elemento flex del
  // marco, fuera del scroll. El área de scroll termina sobre el dock y solo
  // guarda un margen final; ningún contenido queda debajo de la barra.
  const scroll = page.locator(".patient-layout:not(.patient-peek) .pf-scroll");
  await expect(scroll).toBeVisible();
  // La entrada de la pantalla desplaza el contenido unos píxeles: medimos en reposo.
  await scroll.evaluate((el) => Promise.all(el.parentElement.getAnimations().map((a) => a.finished)));
  const reserve = await scroll.evaluate((el) => {
    const layout = el.closest(".patient-layout");
    const dockBar = layout.querySelector(":scope > .patient-footer > .app-dock");
    const space = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-space-4"));
    return {
      layout: parseFloat(getComputedStyle(layout).getPropertyValue("--hm2-dock-space")),
      padding: parseFloat(getComputedStyle(el).paddingBottom),
      space,
      scrollBottom: el.getBoundingClientRect().bottom,
      dockTop: dockBar.getBoundingClientRect().top,
    };
  });
  expect(reserve.layout).toBe(0);
  expect(reserve.space).toBeGreaterThan(0);
  expect(reserve.padding).toBeGreaterThanOrEqual(reserve.space);
  expect(reserve.scrollBottom).toBeLessThanOrEqual(reserve.dockTop + 1);
  // edc49f8d: Protocolo conserva el dock (solo los módulos guiados muestran el
  // compositor). El chat de Vita se abre desde el orbe con el contexto del módulo.
  await dock.getByRole("button", { name: "Inicio", exact: true }).click();
  await homeExplore(page, (label) => label, "Protocolo");
  await expect(dock).toBeVisible();
  // El compositor sigue montado, oculto mientras el dock ocupa el pie.
  await expect(page.locator(".patient-layout:not(.patient-peek) .patient-footer form")).toBeHidden();
  await expect
    .poll(async () => {
      const box = await dock.boundingBox();
      return box ? box.y + box.height : Infinity;
    })
    .toBeLessThanOrEqual(548);
  // Mantener pulsado el orbe abre el chat; Mayús+Intro es su atajo accesible.
  const orb = page.getByRole("button", { name: "Hablar con Vita", exact: true }).first();
  await orb.focus();
  await page.keyboard.press("Shift+Enter");
  const panel = page.locator('[data-vita-panel="protocol"]');
  const input = panel.getByRole("textbox");
  // Al terminar de presentarse, el panel enfoca el compositor vacío. Escribir
  // antes compite con ese foco (con borrador, el panel enfoca el título).
  await expect(input).toBeFocused();
  await input.fill("Hola Vita");
  // WKWebView conserva el alto del documento y reduce el viewport visual con el teclado.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, "height", {
      configurable: true,
      value: 268,
    });
    window.visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/kb-open/);
  await expect
    .poll(async () => {
      const send = await panel
        .getByRole("button", { name: "Enviar", exact: true })
        .boundingBox();
      return send ? send.y + send.height : Infinity;
    })
    .toBeLessThanOrEqual(269);
  await expect(panel.locator(".vita-panel-history")).toBeVisible();
});

for (const scenario of scenarios) {
  const { lang, locale, timeZoneId, midnight } = scenario;
  const t = copy(lang);
  test.describe(`KAN-173 ${lang} / ${timeZoneId}`, () => {
    test.use({
      locale,
      timezoneId: timeZoneId,
      contextOptions: { reducedMotion: "reduce" },
      actionTimeout: 8_000,
    });

    test("KAN173-01 activación, objetivo, plan, ejercicio, dieta, vitales, cofre y cierre offline", async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const ui = controls(page, t);
      const { by, button, heading, text } = ui;
      const fixture = await setUp(page, baseURL, scenario, true);
      // Inicio (AWA-210) no muestra el plan completo: se abre desde "Ver todo".
      const openPlan = async () => {
        await homeExplore(page, t, "Programa");
        await expect(heading("Tu Plan de Bienestar")).toBeVisible();
      };
      await activate(page, ui, lang);
      await objective(page, ui, lang);
      await button("Generar mi plan").press("Enter");
      await openPlan();
      await cancelSOS(page, ui);
      await expect(page.locator(".wh-plan-progress-copy")).toContainText(
        t("{day} de {total} días", { day: 1, total: 365 }),
      );
      await button("Continuar mi plan").click();
      // Cofre bloqueado: nombra los pasos que faltan.
      await expect(page.locator(".pr-step.is-locked")).toBeVisible();
      await cancelSOS(page, ui);

      // Tarjeta «Ahora»: el verbo lleva a la acción del paso.
      const now = (name) =>
        page.locator(".pr-focus").getByRole("button", { name });
      // La sesión del fixture dura 2 min y el reloj está 1 min antes de
      // medianoche: Ejercicio empieza 10 min antes para terminar la sesión el
      // mismo día. Desde aquí el reloj solo avanza (el consentimiento no queda
      // en el futuro).
      const sessionStart = Date.parse(midnight) - 10 * 60_000;
      await page.clock.setFixedTime(new Date(sessionStart));
      await now(new RegExp(`^${t("Empezar sesión")}`)).click();
      await expect(heading("Datos sensibles")).toBeVisible();
      await expect(button("Continuar")).toBeDisabled();
      await by(
        "checkbox",
        "Acepto el uso de mis datos sensibles para mi plan de bienestar.",
      ).click();
      await ui.advance();
      // La vista de Ejercicio abre en la rutina del día; el CTA lleva a la sesión guiada.
      await expect(heading("Tu ejercicio de hoy")).toBeVisible();
      await cancelSOS(page, ui);
      await button("Empezar sesión guiada").click();
      await expect(page.getByRole("timer")).toBeVisible();
      await cancelSOS(page, ui);
      await expect(page.getByRole("timer")).toBeVisible();
      // Terminar antes de tiempo no cuenta: el ejercicio se cumple al llegar a «¡Listo!».
      await page.clock.setFixedTime(new Date(sessionStart + 5 * 60_000));
      await expect(text("¡Listo!")).toBeVisible();
      await button("Terminar sesión").click();
      await expect(heading("¡Sesión hecha!")).toBeVisible();
      await page.clock.setFixedTime(new Date(Date.parse(midnight) - 60_000));
      await ui.back("Volver al protocolo");

      await now(t("Registrar comida")).click();
      await expect(heading("Nutrición")).toBeVisible();
      await cancelSOS(page, ui);
      // Las comidas aparecen plegadas: se abre Desayuno para registrarlo.
      const breakfast = by("region", "Desayuno");
      const toggle = breakfast.locator("button[aria-expanded]").first();
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await breakfast.getByRole("button", { name: t("Lo comí"), exact: true }).click();
      await expect
        .poll(() => fixture.writes.steps.map(({ step }) => step))
        .toEqual(["exercise", "diet"]);
      await ui.back("Volver al protocolo");

      await now(t("Medir ahora")).click();
      await expect(heading("Signos vitales")).toBeFocused();
      await cancelSOS(page, ui);
      const history = by("region", "Historial");
      const unitPopover = page
        .locator("ion-popover")
        .filter({ has: page.getByRole("radio") });
      const chooseUnit = async (unit) => {
        await history.locator("ion-select").click();
        await unitPopover
          .getByRole("radio", { name: unit, exact: true })
          .click();
        await expect(unitPopover).toHaveCount(0);
      };
      await page.context().setOffline(true);
      // AWA-217: el peso ya no es pestaña de Vitales (vive en Salud); la temperatura cubre las unidades.
      for (const [metric, value, canonical, unit, converted] of [
        ["Temperatura", "37", "°C", "°F", /98[,.]6 °F/],
      ]) {
        await by("region", "Mediciones")
          .getByRole("tab", { name: new RegExp("^" + t(metric)) })
          .click();
        await expect(heading(metric)).toBeVisible();
        if (lang === "en") await chooseUnit(canonical);
        await button("Registrar").click();
        const input = page.locator('ion-input[name="vital-value"] input');
        // La hoja entrega el foco al terminar de abrir; se escribe desde ahí.
        await expect(input).toBeFocused();
        await input.pressSequentially(value);
        await expect(input).toHaveValue(value);
        await button("Guardar medición").click();
        await expect(
          history.getByText(`${value} ${canonical}`, { exact: true }),
        ).toBeVisible();
        await chooseUnit(unit);
        await expect(history.getByText(converted)).toBeVisible();
      }
      await page.context().setOffline(false);
      await expect(button("Registrar")).toBeEnabled();
      const retryVitals = button("Reintentar el paso de Vitales");
      if (await retryVitals.isVisible()) await retryVitals.click();
      await expect.poll(() => fixture.writes.steps.map(({ step }) => step)).toEqual(["exercise", "diet", "vitals"]);
      await ui.back("Volver al protocolo");
      await expect(
        text("{done} de {total} pasos", { done: 3, total: 5 }),
      ).toBeVisible();
      // Emocional: tocar una cara completa el paso.
      await now(t("Bien")).click();
      await expect(
        text("{done} de {total} pasos", { done: 4, total: 5 }),
      ).toBeVisible();
      // El cofre se ofrece en la tarjeta «Ahora» y en la lista de «Tu día».
      await expect(by("region", "Tu día").getByRole("button", { name: t("Abrir cofre"), exact: true })).toBeVisible();
      await now(t("Abrir cofre")).click();
      await expect(text("Cofre abierto hoy. Vuelve mañana.")).toBeVisible();
      await button("Cerrar el día").click();
      const form = by("form", "Registro de hoy");
      await expect(form).toBeVisible();
      const symptomsHeading = form.getByRole("heading", { name: t("¿Algo más hoy?"), exact: true });
      expect(await textContrast(symptomsHeading)).toBeGreaterThanOrEqual(4.5);
      await cancelSOS(page, ui);
      await expect(page.locator(".wc-scroll time")).toHaveAttribute(
        "datetime",
        "2026-11-29",
      );
      // AWA-199: el pie (envío y alerta) vive fuera del <form>, asociado por id.
      const submit = page.getByRole("button", {
        name: t("Guardar y cerrar el día"),
        exact: true,
      });
      await submit.click();
      await expect(
        page.getByRole("alert").filter({
          hasText: t("Revisa los valores marcados antes de cerrar el día."),
        }),
      ).toBeVisible();
      // AWA-199: el primer pendiente (sueño) recibe el foco y se desplaza a vista.
      await expect(form.locator('[data-field="sleepHours"]')).toBeFocused();
      const sleep = form.getByRole("slider", { name: t("Sueño"), exact: true });
      // El input es controlado y arranca en 7,5 (SLEEP_RESTING): se mueve a otro
      // valor y vuelve, como un arrastre real, para que el value-tracker de
      // React detecte el cambio y actualice aria-valuetext.
      await sleep.evaluate((el) => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set;
        const emit = (value) => {
          setter.call(el, value);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        };
        emit("6.5");
        emit("7.5");
      });
      await expect(sleep).toHaveAttribute(
        "aria-valuetext",
        t("{hours} horas {minutes} minutos", { hours: 7, minutes: 30 }),
      );
      await form
        .getByRole("radiogroup", { name: t("Energía"), exact: true })
        .getByRole("radio", { name: t("Energía {value} de 5", { value: 4 }) })
        .click();
      await form.getByRole("button", { name: t("Bajar dolor"), exact: true }).click();
      await form
        .getByRole("radiogroup", { name: t("¿Cuánto seguiste tu plan?") })
        .getByRole("radio", { name: t("Casi"), exact: true })
        .click();
      const radio = by("radio", "Sí");
      await radio.focus();
      await page.keyboard.press("Space");
      await expect(radio).toBeChecked();
      await page.context().setOffline(true);
      await submit.click();
      await expect(heading("Día cerrado")).toBeFocused();
      await expect(
        text(
          "Guardado en este dispositivo. Se sincronizará al volver la conexión.",
        ),
      ).toBeVisible();
      expect(fixture.writes.closures).toEqual([]);
      await page.context().setOffline(false);
      await expect(text("Cierre sincronizado.")).toBeVisible();
      expect(fixture.writes.closures).toEqual([
        {
          path: expect.stringMatching(/\/logs\/1\?createIfAbsent=true$/),
          body: {
            adh: 0.7,
            sleep: 7.5,
            energy: 4,
            pain: 0,
            sym: [],
            w: null,
            waist: null,
            ex: true,
          },
        },
      ]);
      await ui.back("Volver al inicio");
      // El cierre se abrió desde Inicio: vuelve a él, no a la pantalla del plan.
      await expect(button("Abrir SOS de emergencia")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("img", { name: t("Racha {count}", { count: 1 }), exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: t("Puntos {count}. Ver detalle", { count: 70 }), exact: true })).toBeVisible();
      await homeExplore(page, t, "Protocolo");
      await expect(page.locator(".pr-count")).toHaveText(t("{done} de {total} pasos", { done: 5, total: 5 }));
      await expect(page.locator(".pr-reward")).toHaveText(t("+{points} puntos del cofre", { points: 30 }));
      expect(fixture.writes.steps.map(({ step }) => step)).toEqual(["exercise", "diet", "vitals", "emotional", "chest"]);
      fixture.nextDay();
      await page.clock.setFixedTime(new Date(Date.parse(midnight) + 60_000));
      await page.reload();
      await openPlan();
      await expect(page.locator(".wh-plan-progress-copy")).toContainText(
        t("{day} de {total} días", { day: 2, total: 365 }),
      );
      await button("Continuar mi plan").click();
      await expect(
        text("{done} de {total} pasos", { done: 0, total: 5 }),
      ).toBeVisible();
      await expect(page.locator(".pr-step.is-locked")).toBeVisible();
      await ui.back("Volver al inicio");
      // Vuelve a la pantalla del plan, que conserva el menú de cabecera.
      await button("Más opciones").click();
      await button("Cerrar el día").click();
      await expect(form).toBeVisible();
      await expect(page.locator(".wc-scroll time")).toHaveAttribute(
        "datetime",
        "2026-11-30",
      );
      await button("Más opciones").click();
      await by("navigation", "Navegación principal")
        .getByRole("button", { name: t("Perfil"), exact: true })
        .click();
      const plan = by("region", "Mi plan");
      await plan.getByText(t("Signos vitales"), { exact: true }).click();
      // AWA-217: el peso vive en Salud; aquí queda un enlace donde estaba su tab.
      await expect(
        by("region", "Mediciones").getByRole("tab", { name: new RegExp("^" + t("Peso")) }),
      ).toHaveCount(0);
      await expect(button("Peso: está en Salud")).toBeVisible();
      await by("region", "Mediciones")
        .getByRole("tab", { name: new RegExp("^" + t("Temperatura")) })
        .click();
      await expect(history.getByText(/98[,.]6 °F/)).toBeVisible();
      await ui.back("Volver al perfil");
      await plan.getByText(t("Año 365"), { exact: true }).click();
      await expect(heading("Año 365")).toBeFocused();
      await expect(text("Mejor racha").locator("..")).toContainText(
        t("1 día"),
      );
      expect(fixture.writes.closures).toHaveLength(1);
      expect(fixture.writes.activation).toEqual([
        "/api/auth/paid-activation/demo/app/check-activation",
        "/api/auth/paid-activation/demo/app/complete-manual",
        "/api/auth/login",
      ]);
      // Solo contactos: el PUT parcial no toca aseguradora ni otros datos del perfil.
      expect(fixture.writes.contacts).toEqual([{
        emergencyName: "Luis QA", emergencyRelationship: "", emergencyPhone: "+573001234567", emergencyEmail: "",
        secondaryEmergencyContact: { name: "", relationship: "", phone: "", email: "" },
      }]);
      expect(fixture.writes.journey).toEqual([expect.objectContaining({
        name: "Ana", email: "qa@example.invalid", goal: "bajar", sex: "F", age: 34, activity: 2,
        parq: Array(7).fill(0), nqs: Array(6).fill(0),
        terms: { version: expect.any(String), acceptedAt: new Date(Date.parse(midnight) - 60_000).toISOString() },
      })]);
      expect(fixture.writes.sos).toEqual([]);
    });

    test("KAN173-02 bloqueos de edad, IMC, PAR-Q, NQS y términos", async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(75_000);
      await setUp(page, baseURL, scenario, true);
      const ui = controls(page, t);
      await activate(page, ui, lang, { checkTerms: true });
      await objective(page, ui, lang, { checkGates: true });
      await expect(ui.button("Generar mi plan")).toBeDisabled();
    });

    test("KAN173-03 Comunidad, Medicamentos y regreso a Perfil", async ({
      page,
      baseURL,
    }) => {
      await setUp(page, baseURL, scenario);
      const ui = controls(page, t);
      const { by, button, heading, text } = ui;
      await homeProfile(page, t);
      const plan = by("region", "Mi plan");
      await expect(plan).toBeVisible();
      await cancelSOS(page, ui);
      await plan.getByText(t("Comunidad"), { exact: true }).click();
      await expect(heading("Comunidad")).toBeVisible();
      await expect(button("Publicar")).toBeVisible();
      await expect(text("Reto del día")).toHaveCount(0);
      await cancelSOS(page, ui);
      await ui.back("Volver a la app");
      await expect(plan).toBeVisible();
      await plan
        .getByText(t("Control de medicamentos"), { exact: true })
        .click();
      await expect(heading("Control de medicamentos")).toBeVisible();
      // 1f19be02: con tomas a demanda, el vacío de «Hoy» habla de dosis programadas.
      await expect(
        by("region", "Dosis de hoy").getByRole("heading", {
          name: t("Sin medicamentos programados"),
          exact: true,
        }),
      ).toBeVisible();
      await cancelSOS(page, ui);
      for (const [value, label] of [
        ["list", "Mi lista"],
        ["reports", "Reportes"],
      ]) {
        const tab = page.locator(`ion-segment-button[value="${value}"]`);
        await expect(tab).toHaveText(t(label));
        await tab.click();
        await expect(tab).toHaveClass(/segment-button-checked/);
      }
      await ui.back("Volver");
      await expect(plan).toBeVisible();
    });

    test("KAN173-04 SOS en preferencias, privacidad, Año 365 y cambio de objetivo", async ({
      page,
      baseURL,
    }) => {
      const fixture = await setUp(page, baseURL, scenario);
      const ui = controls(page, t);
      const { by, button, heading, text, advance } = ui;
      await homeExplore(page, t, "Notificaciones");
      await expect(heading("Preferencias de notificaciones")).toBeVisible();
      await cancelSOS(page, ui);
      await ui.back("Volver al perfil");
      // La pila vuelve al origen (Inicio): abrimos Perfil para seguir el recorrido.
      await homeProfile(page, t);
      await text("Privacidad y datos").click();
      await expect(heading("Privacidad y datos")).toBeVisible();
      await cancelSOS(page, ui);
      await ui.back("Volver al perfil");
      const plan = by("region", "Mi plan");
      await plan.getByText(t("Año 365"), { exact: true }).click();
      await by(
        "checkbox",
        "Acepto el uso de mis datos sensibles para mi plan de bienestar.",
      ).click();
      await advance();
      await expect(heading("Año 365")).toBeFocused();
      await cancelSOS(page, ui);
      await button("Más opciones").click();
      await by("navigation", "Navegación principal")
        .getByRole("button", { name: t("Perfil"), exact: true })
        .click();
      // El orbe de Vita flota sobre el borde inferior: centramos el botón antes de tocarlo.
      const changeGoal = plan.getByText(t("Cambiar objetivo"), { exact: true });
      await changeGoal.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await changeGoal.click();
      await expect(heading("Antes de cambiar tu objetivo")).toBeVisible();
      await cancelSOS(page, ui);
      expect(fixture.writes.sos).toEqual([]);
    });
  });
}
