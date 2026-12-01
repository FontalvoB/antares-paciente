import assert from "node:assert/strict";
import { expect, test } from "playwright/test";
import {
  buildPacket, HISTORY_TERMINAL_KEY, OP, YCBT_SERVICE, YCBT_CHAR_C1, YCBT_CHAR_C3,
} from "../src/devices/ycbt/protocol.ts";

const day = "2026-11-30";
const initialTime = day + "T17:00:00.000Z";
const aggregateTime = day + "T11:00:00.000Z";
const accountA = "11111111-1111-4111-8111-111111111111";
const accountB = "22222222-2222-4222-8222-222222222222";
const watchId = "qa-r88";
const vitalsPath = "/api/v1/me/vitals";

function accessToken(id, exp = 4_000_000_000) {
  return "qa." + Buffer.from(JSON.stringify({ sub: id, aud: "app", exp })).toString("base64url") + ".qa";
}

// Adaptador HTTP en memoria: separa titulares y exige repetir exactamente
// el PUT para que el API acepte un ID ya guardado. No prepara datos de vitales.
async function fixtureApi(page, baseURL, { loseFirst, holdFirst, initialExpiry } = {}) {
  const attempts = [];
  const legacy = [];
  const ledger = new Map();
  let release;
  let refreshToken = accessToken(accountA, initialExpiry);
  const heldResponse = new Promise(resolve => { release = resolve; });
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    const token = request.headers().authorization?.split(".")[1];
    const owner = token ? JSON.parse(Buffer.from(token, "base64url").toString()).sub : null;
    const reply = json => route.fulfill({ json });
    const session = accessToken => reply({ accessToken, expiresIn: 86400 });
    const profile = id => ({ id, email: "qa@example.test", firstName: "Paciente", lastName: "QA", roles: ["Patient"], permissions: [] });
    switch (url.pathname) {
      case "/api/auth/refresh": return session(refreshToken);
      case "/api/auth/login": return session(accessToken(accountB));
      case "/api/auth/logout": return route.fulfill({ status: 204 });
      case "/api/auth/me": return reply(profile(owner));
      case "/api/v1/me/patient-profile": return reply({ ...profile(owner), patientId: owner, documentNumber: "QA" });
      case "/api/v1/telemedicine/me": return reply({ patient: { id: owner, organizationId: owner }, clinics: [] });
      case "/api/v1/appointments/mine": return reply({ items: [], totalCount: 0 });
      case "/api/v1/telemedicine/requests/mine": return reply([]);
      case "/api/v1/program/me/device-metrics": {
        legacy.push({ owner, payload: request.postDataJSON() });
        return reply({ date: day, codes: [], observedAt: initialTime });
      }
      case vitalsPath: {
        if (!owner) return route.fulfill({ status: 401 });
        const rows = ledger.get(owner) ?? new Map();
        ledger.set(owner, rows);
        if (request.method() === "GET") {
          const grouped = new Map();
          for (const capture of rows.values()) {
            const list = grouped.get(capture.metric) ?? [];
            list.unshift({
              value: capture.value, diastolic: capture.diastolic ?? null, source: capture.source, sourceChannel: null,
              measuredAt: capture.observedAt, timezoneOffset: 300, device: capture.device ?? null, note: null,
            });
            grouped.set(capture.metric, list);
          }
          return reply({ today: day, days: [...grouped].map(([metric, [current, ...previous]]) => ({ metric, date: day, current, previous })) });
        }
        assert.equal(request.method(), "PUT");
        const capture = request.postDataJSON();
        attempts.push({ owner, ...capture });
        if (rows.has(capture.id)) assert.deepEqual(capture, rows.get(capture.id));
        rows.set(capture.id, capture);
        if (loseFirst === capture.metric) {
          loseFirst = undefined;
          return route.abort();
        }
        if (holdFirst === capture.metric) {
          holdFirst = undefined;
          await heldResponse;
        }
        return route.fulfill({ status: 204 });
      }
      default: return url.pathname.startsWith("/api/") ? route.fulfill({ status: 404, json: {} }) : route.continue();
    }
  });
  return { attempts, legacy, ledger, release, refreshAs: id => { refreshToken = accessToken(id); } };
}

async function mockHealth(page, holdAuthorization) {
  await page.addInitScript(({ day, start, holdAuthorization }) => {
    const bridge = { requests: 0, reads: 0 };
    const authorization = holdAuthorization
      ? new Promise(resolve => { window.kan159ReleaseHealthAuthorization = resolve; })
      : undefined;
    window.kan159Health = bridge;
    window.CapacitorCustomPlatform = { name: "ios" };
    window.Capacitor = {
      PluginHeaders: [{ name: "WellnessHealth", methods: ["status", "requestRead", "read"].map(name => ({ name, rtype: "promise" })) }],
      async nativePromise(plugin, method, options) {
        if (plugin !== "WellnessHealth") throw new Error(`Plugin inesperado: ${plugin}`);
        if (method === "status") return { availability: "available" };
        if (method === "requestRead") { bridge.requests++; await authorization; return; }
        bridge.reads++;
        if (!bridge.requests) throw new Error("No se pidió permiso de lectura");
        if (options.metric === "steps" && options.start === start) {
          return { records: [{ id: "steps-qa", start, end: options.end, value: 4321 }] };
        }
        if (options.metric === "sleep") {
          return { records: [{ id: "sleep-qa", start: Date.parse(day + "T02:00:00Z"), end: Date.parse(day + "T09:30:00Z"), value: 450 }] };
        }
        return { records: [] };
      },
    };
  }, { day, start: Date.parse(day + "T05:00:00Z"), holdAuthorization });
}

// El driver R88 real recibe tramas via un transporte GATT simulado.
async function mockWatch(page) {
  await page.addInitScript(({ id, uuid, control, notify, battery, noHistory }) => {
    const device = Object.assign(new EventTarget(), { id, name: "R88 QA" });
    const service = { uuid, device };
    const chars = new Map([control, notify].map(key => {
      const char = new EventTarget();
      const write = async data => {
        const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        if (bytes[0] === 0x02 && bytes[1] === 0x00) emit(control, battery);
        if (bytes[0] === 0x05 && bytes[1] !== noHistory[1]) emit(notify, noHistory);
      };
      Object.assign(char, {
        uuid: key, service, properties: {}, startNotifications: async () => char,
        stopNotifications: async () => char, writeValueWithResponse: write, writeValueWithoutResponse: write,
      });
      return [key, char];
    }));
    function emit(key, frame) {
      const char = chars.get(key);
      char.value = new DataView(Uint8Array.from(frame).buffer);
      char.dispatchEvent(new Event("characteristicvaluechanged"));
    }
    service.getCharacteristics = async () => [...chars.values()];
    service.getCharacteristic = async key => chars.get(key);
    device.gatt = {
      connected: false,
      connect: async () => { device.gatt.connected = true; return device.gatt; },
      disconnect: () => { device.gatt.connected = false; },
      getPrimaryServices: async () => [service],
      getPrimaryService: async () => service,
    };
    Object.defineProperty(navigator, "bluetooth", {
      value: { getAvailability: async () => true, requestDevice: async () => device },
    });
    window.kan159Radio = frame => emit(notify, frame);
  }, {
    id: watchId, uuid: YCBT_SERVICE, control: YCBT_CHAR_C1, notify: YCBT_CHAR_C3,
    battery: Array.from(buildPacket(OP.GET_DEVICE_INFO, [0, 0, 13, 1, 0, 90])),
    noHistory: Array.from(buildPacket(0x0500 | HISTORY_TERMINAL_KEY)),
  });
}

const controls = (page, name) => page.getByRole("navigation", { name: "Controles QA" }).getByRole("button", { name, exact: true });
const sensitive = page => page.getByRole("checkbox", { name: /Acepto el uso de mis datos sensibles/ });
const apple = page => page.getByRole("checkbox", { name: /Acepto conectar Apple Health/ });
const synced = page => page.getByRole("heading", { name: "Datos de bienestar actualizados" });
const history = page => page.getByRole("region", { name: "Historial", exact: true });

async function open(page, { watch = false, holdAuthorization = false } = {}) {
  await page.addInitScript(() => localStorage.setItem("antares_lang", "es"));
  await page.clock.setFixedTime(new Date(initialTime));
  await (watch ? mockWatch(page) : mockHealth(page, holdAuthorization));
  await page.goto("/e2e/kan159-device-fixture.html" + (watch ? "?device=watch" : ""));
  await expect(controls(page, "Dispositivo QA")).toBeVisible();
}

async function authorizeHealth(page) {
  await page.getByRole("button", { name: "Autorizar lectura", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
}

async function consent(page, { useApple = true } = {}) {
  await controls(page, "Privacidad QA").click();
  await sensitive(page).click();
  if (useApple) await apple(page).click();
  await controls(page, "Dispositivo QA").click();
}

async function connectWatch(page) {
  await page.getByRole("button", { name: "Buscar dispositivo", exact: true }).click();
  await page.locator("ion-item.group-item").filter({ has: page.getByRole("heading", { name: "R88 QA", exact: true }) }).click();
  await expect(page.getByRole("button", { name: "Sincronizar ahora", exact: true })).toBeVisible({ timeout: 15_000 });
}

function emitWatch(page, type, payload) {
  return page.evaluate(bytes => window.kan159Radio(bytes), Array.from(buildPacket(type, payload)));
}

test("Apple Health no lee sin permiso y activa vitales tras aceptar datos sensibles", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL);
  await open(page);
  await authorizeHealth(page);
  await expect(page.getByRole("heading", { name: "Privacidad y datos" })).toBeVisible();
  expect(await page.evaluate(() => window.kan159Health)).toEqual({ requests: 0, reads: 0 });
  await apple(page).click();
  await controls(page, "Dispositivo QA").click();
  await authorizeHealth(page);
  await expect(synced(page)).toBeVisible();
  expect(api.attempts).toHaveLength(0);
  expect(api.legacy).toHaveLength(1);

  // El mismo total ya se envió al programa. El nuevo consentimiento debe
  // habilitar también el registro de vitales sin repetir el POST anterior.
  await consent(page, { useApple: false });
  await expect.poll(() => api.attempts.map(row => row.metric)).toEqual(["steps", "sleep"]);
  await expect(synced(page)).toBeVisible();
  expect(api.legacy).toHaveLength(1);
  expect(api.attempts).toMatchObject([
    { owner: accountA, source: "apple", metric: "steps", value: 4321, observedAt: aggregateTime },
    { owner: accountA, source: "apple", metric: "sleep", value: 7.5, observedAt: aggregateTime },
  ]);
  await controls(page, "Vitales QA").click();
  await page.getByRole("button", { name: /^Sueño/ }).click();
  await expect(history(page).getByText("7,5 h", { exact: true })).toBeVisible();
  await expect(history(page).getByText("Apple", { exact: true })).toBeVisible();
});

test("un reintento de Apple Health conserva ID y fecha cuando la respuesta se perdió", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL, { loseFirst: "sleep" });
  await open(page);
  await consent(page);
  await authorizeHealth(page);
  await expect(page.getByRole("heading", { name: /faltan por guardar/ })).toBeVisible();
  expect(api.attempts).toHaveLength(2);

  await page.clock.setFixedTime(new Date(day + "T17:08:00Z"));
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(synced(page)).toBeVisible();
  expect(api.attempts.filter(row => row.metric === "sleep")).toEqual([api.attempts[1], api.attempts[1]]);
  expect(api.ledger.get(accountA).size).toBe(2);
  expect(api.legacy).toHaveLength(1);
  await controls(page, "Vitales QA").click();
  await page.getByRole("button", { name: /^Sueño/ }).click();
  await expect(history(page).getByText("7,5 h", { exact: true })).toHaveCount(1);
});

test("retirar Apple Health durante un envío evita que se envíe la siguiente métrica", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL, { holdFirst: "steps" });
  await open(page);
  await consent(page);
  try {
    await authorizeHealth(page);
    await expect.poll(() => api.attempts.length).toBe(1);
    await controls(page, "Privacidad QA").click();
    await apple(page).click();
    await expect(apple(page)).not.toBeChecked();
    await controls(page, "Dispositivo QA").click();
    await expect(page.getByRole("heading", { name: "Sincronizando tus datos…" })).toBeVisible();
  } finally {
    api.release();
  }
  await expect(page.getByRole("heading", { name: "Sincronizando tus datos…" })).toBeHidden();
  expect(api.attempts.map(row => row.metric)).toEqual(["steps"]);
  expect(api.legacy).toHaveLength(0);
});

test("retirar Apple Health mientras responde el permiso nativo evita la lectura", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL);
  await open(page, { holdAuthorization: true });
  await consent(page);
  try {
    await authorizeHealth(page);
    await expect.poll(() => page.evaluate(() => window.kan159Health.requests)).toBe(1);
    await controls(page, "Privacidad QA").click();
    await apple(page).click();
    await expect(apple(page)).not.toBeChecked();
    await controls(page, "Dispositivo QA").click();
    await expect(page.getByRole("heading", { name: "Sincronizando tus datos…" })).toBeVisible();
  } finally {
    await page.evaluate(() => window.kan159ReleaseHealthAuthorization());
  }
  await expect(page.getByRole("heading", { name: "Sincronizando tus datos…" })).toBeHidden();
  expect(await page.evaluate(() => window.kan159Health.reads)).toBe(0);
  expect(api.attempts).toHaveLength(0);
  expect(api.legacy).toHaveLength(0);
});

test("cerrar sesión durante el envío aísla las capturas al entrar con otra cuenta", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL, { holdFirst: "steps" });
  await open(page);
  await consent(page);
  try {
    await authorizeHealth(page);
    await expect.poll(() => api.attempts.length).toBe(1);
    await controls(page, "Salir QA").click();
    const login = page.locator("form.auth-form");
    await login.locator("ion-input input").first().fill("otra-cuenta@example.test");
    await login.locator("#login-password input").fill("solo-para-qa");
    await login.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(controls(page, "Vitales QA")).toBeVisible();
  } finally {
    api.release();
  }
  await controls(page, "Vitales QA").click();
  await sensitive(page).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(history(page).getByText("Sin registros en este período.")).toBeVisible();
  expect(api.attempts.map(row => [row.owner, row.metric])).toEqual([[accountA, "steps"]]);
  expect(api.legacy).toHaveLength(0);
  expect(api.ledger.get(accountB).size).toBe(0);
});

test("Bluetooth convierte una trama R88 y recupera un PUT fallido sin duplicarlo", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL, { loseFirst: "bloodPressure" });
  await open(page, { watch: true });
  await consent(page, { useApple: false });
  await connectWatch(page);

  // La app recibe bytes, no un DTO de vitales ya convertido.
  await emitWatch(page, OP.UPLOAD_BLOOD, [118, 78, 72, 0, 98]);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => api.attempts.length).toBe(1);
  await expect.poll(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    return api.attempts.length;
  }).toBe(4);

  const pressures = api.attempts.filter(row => row.metric === "bloodPressure");
  expect(pressures).toEqual([pressures[0], pressures[0]]);
  expect(api.ledger.get(accountA).size).toBe(3);
  expect(pressures[0]).toMatchObject({ owner: accountA, value: 118, diastolic: 78, device: watchId, source: "watch", observedAt: initialTime });
  expect(api.attempts.find(row => row.metric === "heartRate")).toMatchObject({ value: 72, source: "watch" });
  expect(api.attempts.find(row => row.metric === "oxygen")).toMatchObject({ value: 98, source: "watch" });
  await controls(page, "Vitales QA").click();
  await page.getByRole("button", { name: /^Presión arterial/ }).click();
  await expect(history(page).getByText("118/78 mmHg", { exact: true })).toBeVisible();
  await expect(history(page).getByText("Reloj", { exact: true })).toBeVisible();
  await expect(history(page).locator("time")).toHaveAttribute("datetime", initialTime);
});

test("Bluetooth no envía datos locales de otra cuenta si el refresh cambia al titular", async ({ page, baseURL }) => {
  const api = await fixtureApi(page, baseURL, { initialExpiry: Date.parse(initialTime) / 1000 + 300 });
  await open(page, { watch: true });
  await consent(page, { useApple: false });
  await connectWatch(page);
  await expect(controls(page, "Volcar historial QA")).toBeEnabled();

  // Control positivo: la captura original sí llega por ambos contratos.
  await emitWatch(page, OP.LIVE_STATUS, [0x57, 0x04, 0, 0, 0, 0]); // 1111 pasos
  await controls(page, "Volcar historial QA").click();
  await expect(page.getByText("Volcados QA: 1", { exact: true })).toBeVisible();
  expect(api.attempts).toMatchObject([{ owner: accountA, source: "watch", metric: "steps", value: 1111 }]);
  expect(api.legacy).toMatchObject([{ owner: accountA, payload: { steps: 1111 } }]);

  // Un refresh iniciado por AppContext renueva el JWT antes de que la vista del
  // reloj de la cuenta anterior se desmonte.
  api.refreshAs(accountB);
  await page.clock.setFixedTime(new Date(day + "T17:06:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("copp_access_token"))).toBe(accessToken(accountB));
  await emitWatch(page, OP.LIVE_STATUS, [0xae, 0x08, 0, 0, 0, 0]); // 2222 pasos locales, aún de A
  await controls(page, "Volcar historial QA").click();
  await expect(page.getByText("Volcados QA: 2", { exact: true })).toBeVisible();
  expect(api.attempts).toHaveLength(1);
  expect(api.legacy).toHaveLength(1);
});
