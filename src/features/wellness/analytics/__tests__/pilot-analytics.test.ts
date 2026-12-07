import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ token: null as string | null, refresh: vi.fn() }));
const native = vi.hoisted(() => ({ resume: undefined as (() => void) | undefined, enabled: false }));

vi.mock("../../../../utils/authApi", () => ({
  getAccessToken: () => auth.token,
  sharedRefresh: auth.refresh,
}));
vi.mock("../../../../utils/apiBaseUrl", () => ({ getApiBaseUrl: () => "" }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.enabled },
}));
vi.mock("@capacitor/app", () => ({
  App: { addListener: async (_name: string, listener: () => void) => {
    native.resume = listener;
    return { remove: () => { native.resume = undefined; } };
  } },
}));

const OWNER = "92164b35-ccd3-4bf6-ab75-872f6e777914";
const OTHER = "6b10fdff-8948-4840-9199-b5cb33ef3827";
const SUBMISSION = "40e1fe56-d61d-4e61-b89b-5d054b986242";
const UNTRACKED = "80ae716c-cac2-4ae7-b573-d426412bb831";
const ROUTE = "/api/v1/analytics/pilot/events/batch";
const DATE = "2026-12-07T15:00:00.000Z";
const UUID4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const fetchMock = vi.fn<typeof fetch>();
const cleanups = new Set<() => void>();
let online: boolean;

function jwt(subject: string) {
  return `header.${btoa(JSON.stringify({ sub: subject })).replace(/=+$/, "")}.signature`;
}

function response(status: number, headers?: HeadersInit) {
  return new Response(null, { status, headers });
}

async function moduleForTest() {
  return import("../pilot-analytics");
}
type Pilot = Awaited<ReturnType<typeof moduleForTest>>;

function start(pilot: Pilot, owner = OWNER) {
  const cleanup = pilot.startPilotAnalyticsDelivery(owner);
  cleanups.add(cleanup);
  return () => { cleanups.delete(cleanup); cleanup(); };
}

function wake() {
  window.dispatchEvent(new Event("online"));
}

async function advance(ms = 10) {
  await vi.advanceTimersByTimeAsync(ms);
}

function request(index = 0) {
  const [url, options] = fetchMock.mock.calls[index];
  return {
    url,
    method: options?.method,
    authorization: new Headers(options?.headers).get("Authorization"),
    body: JSON.parse(String(options?.body)),
    signal: options?.signal,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(DATE));
  vi.resetModules();
  vi.stubEnv("VITE_PILOT_ANALYTICS", "true");
  vi.stubGlobal("fetch", fetchMock);
  online = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  localStorage.clear();
  auth.token = jwt(OWNER);
  auth.refresh.mockReset().mockResolvedValue({ status: 401, result: null });
  native.enabled = false;
  native.resume = undefined;
  fetchMock.mockReset().mockImplementation(async () => response(204));
});

afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups.clear();
  localStorage.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pilot analytics delivery", () => {
  it("is off by default, and without consent it neither collects nor transmits", async () => {
    vi.stubEnv("VITE_PILOT_ANALYTICS", "");
    const disabled = await moduleForTest();
    expect(disabled.PILOT_ANALYTICS_AVAILABLE).toBe(false);
    disabled.setPilotAnalyticsConsent(OWNER, true);
    disabled.notePilotPlanSubmission(OWNER, SUBMISSION);
    disabled.recordPilotPlanGenerated(OWNER, SUBMISSION);
    start(disabled)();
    expect(disabled.hasPilotAnalyticsConsent(OWNER)).toBe(false);

    vi.stubEnv("VITE_PILOT_ANALYTICS", "true");
    vi.resetModules();
    const enabled = await moduleForTest();
    expect(enabled.PILOT_ANALYTICS_AVAILABLE).toBe(true);
    expect(enabled.hasPilotAnalyticsConsent(OWNER)).toBe(false);
    start(enabled);
    enabled.notePilotPlanSubmission(OWNER, SUBMISSION);
    enabled.recordPilotPlanGenerated(OWNER, SUBMISSION);
    wake();
    await advance();
    expect(localStorage.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rehydrates offline, sends only the allowlisted event and acknowledges a logical event once", async () => {
    online = false;
    const first = await moduleForTest();
    expect(first.setPilotAnalyticsConsent(OWNER, true)).toBe(true);
    expect(first.hasPilotAnalyticsConsent(OTHER)).toBe(false);
    const stop = start(first);
    first.recordPilotPlanGenerated(OWNER, UNTRACKED);
    first.notePilotPlanSubmission(OWNER, SUBMISSION);
    first.recordPilotPlanGenerated(OWNER, SUBMISSION);
    first.recordPilotPlanGenerated(OWNER, SUBMISSION);
    await advance();
    expect(fetchMock).not.toHaveBeenCalled();

    stop();
    vi.resetModules();
    vi.setSystemTime(new Date("2026-12-07T16:00:00.000Z"));
    const restarted = await moduleForTest();
    online = true;
    const stopRestarted = start(restarted);
    wake();
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = request();
    expect(sent).toMatchObject({ url: ROUTE, method: "POST", authorization: `Bearer ${jwt(OWNER)}` });
    expect(sent.body).toEqual({ events: [{
      name: "plan_generado", occurredAt: DATE, eventId: expect.stringMatching(UUID4),
    }] });
    expect(sent.body.events[0].eventId).not.toBe(SUBMISSION);

    stopRestarted();
    vi.resetModules();
    const afterAcknowledgment = await moduleForTest();
    start(afterAcknowledgment);
    afterAcknowledgment.notePilotPlanSubmission(OWNER, SUBMISSION);
    afterAcknowledgment.recordPilotPlanGenerated(OWNER, SUBMISSION);
    wake();
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("honors Retry-After and retains the exact event across a rejected request, 503, and 204", async () => {
    fetchMock.mockImplementationOnce(async () => response(429, { "Retry-After": "60" }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockImplementationOnce(async () => response(503));
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotPlanSubmission(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    start(pilot);
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(59_000);
    wake();
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(15 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (let i = 1; i < 4; i++) expect(request(i).body).toEqual(request().body);
    wake();
    await advance(15 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("checks the owner after refresh and never retries the first account under another JWT", async () => {
    fetchMock.mockImplementationOnce(async () => response(401));
    auth.refresh.mockImplementationOnce(async () => {
      auth.token = jwt(OTHER);
      return { status: 200, result: { accessToken: auth.token } };
    });
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotPlanSubmission(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    start(pilot);
    await advance();
    expect(auth.refresh).toHaveBeenCalledOnce();
    expect(pilot.setPilotAnalyticsConsent(OTHER, true)).toBe(true);
    start(pilot, OTHER);
    wake();
    await advance(15 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(request().authorization).toBe(`Bearer ${jwt(OWNER)}`);
  });

  it("retries the same event after a same-account refresh, and does not post until refresh succeeds", async () => {
    fetchMock.mockImplementationOnce(async () => response(401));
    const renewed = jwt(OWNER).replace(/\.signature$/, ".renewed");
    auth.refresh.mockResolvedValueOnce({ status: 503, result: null }).mockImplementationOnce(async () => {
      auth.token = renewed;
      return { status: 200, result: { accessToken: renewed } };
    });
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotPlanSubmission(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    start(pilot);
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(3000);
    expect(auth.refresh).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(request(1).authorization).toBe(`Bearer ${renewed}`);
    expect(request(1).body).toEqual(request().body);
  });

  it("withdrawal cancels in-flight delivery, clears pending events, and does not backfill after reacceptance", async () => {
    let complete!: (res: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotPlanSubmission(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    start(pilot);
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(pilot.setPilotAnalyticsConsent(OWNER, false)).toBe(true);
    expect(pilot.hasPilotAnalyticsConsent(OWNER)).toBe(false);
    expect(request().signal?.aborted).toBe(true);
    complete(response(503));
    await advance();

    pilot.notePilotPlanSubmission(OWNER, UNTRACKED);
    pilot.recordPilotPlanGenerated(OWNER, UNTRACKED);
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, UNTRACKED);
    wake();
    await advance(15 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("delivers queued events on native resume without a browser online event", async () => {
    native.enabled = true;
    online = false;
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotPlanSubmission(OWNER, SUBMISSION);
    pilot.recordPilotPlanGenerated(OWNER, SUBMISSION);
    const stop = start(pilot);
    await advance();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(native.resume).toBeTypeOf("function");
    online = true;
    native.resume?.();
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
    await advance();
    expect(native.resume).toBeUndefined();
  });
});

describe("pilot analytics catalog producers", () => {
  const rewards = (localDate: string, level: number, streak: number, closed = false) =>
    ({ today: { localDate, closed }, level, streak });

  async function sentEvents(pilot: Pilot) {
    start(pilot);
    wake();
    await advance();
    return fetchMock.mock.calls.flatMap((_, index) => request(index).body.events as Record<string, unknown>[]);
  }

  it("sends each catalog event once per logical key, with only the allowlisted dimensions", async () => {
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.recordPilotEvent({ name: "objetivo_elegido" }, "objetivo:a");
    pilot.recordPilotEvent({ name: "objetivo_elegido" }, "objetivo:a");
    pilot.recordPilotEvent({ name: "paso_completado", properties: { paso: "nutrition" } }, "paso:diet:2026-12-07");
    pilot.recordPilotEvent({ name: "medicion_registrada", properties: { tipo: "spo2", origen: "ble" } }, "medicion:x");
    pilot.recordPilotVitaQuery("diet");
    pilot.recordPilotVitaQuery("community");
    pilot.recordPilotVitaQuery();
    // Fuera del contrato: nombre desconocido, dimensión inválida o propiedad extra.
    pilot.recordPilotEvent({ name: "registro_libre" } as never);
    pilot.recordPilotEvent({ name: "paso_completado", properties: { paso: "chest" } } as never);
    pilot.recordPilotEvent({ name: "sos_activado", properties: { lat: 1 } } as never, "sos:1");
    const events = await sentEvents(pilot);
    expect(events.map(({ eventId, occurredAt, ...rest }) => {
      expect(eventId).toMatch(UUID4);
      expect(occurredAt).toBe(DATE);
      return rest;
    })).toEqual([
      { name: "objetivo_elegido" },
      { name: "paso_completado", properties: { paso: "nutrition" } },
      { name: "medicion_registrada", properties: { tipo: "spo2", origen: "ble" } },
      { name: "ia_consulta", properties: { modulo: "nutrition" } },
      { name: "ia_consulta", properties: { modulo: "wellness" } },
      { name: "ia_consulta", properties: { modulo: "wellness" } },
      { name: "sos_activado" },
    ]);
    expect(JSON.stringify(events)).not.toContain("objetivo:a");
  });

  it("does not capture for another session account or without consent", async () => {
    const pilot = await moduleForTest();
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:1");
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:2", OTHER);
    pilot.observePilotRewards(OTHER, rewards("2026-12-07", 1, 0));
    expect(await sentEvents(pilot)).toEqual([]);
  });

  it("derives level, streak loss and day closure from observed reward transitions only", async () => {
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    // La primera instantánea es la base: un día ya cerrado o un nivel previo no emiten nada.
    pilot.observePilotRewards(OWNER, rewards("2026-12-06", 3, 4, true));
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 3, 4));
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 4, 5, true));
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 4, 5, true));
    pilot.observePilotRewards(OWNER, rewards("2026-12-08", 4, 0));
    pilot.observePilotRewards(OWNER, rewards("2026-12-08", 3, 0));
    pilot.observePilotRewards(OWNER, rewards("2026-12-08", 4, 0));
    // El cierre explícito comparte la clave del día con la transición observada.
    pilot.recordPilotEvent({ name: "protocolo_completado" }, "protocolo:2026-12-07");
    expect((await sentEvents(pilot)).map((event) => event.name)).toEqual([
      "nivel_subido", "protocolo_completado", "racha_perdida",
    ]);
  });

  it("ignores late reward reads so a stale poll never fabricates a streak loss or closure", async () => {
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 3, 4));
    // Escritura del cofre y cierre: nivel 4, racha 5 y día cerrado.
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 4, 5, true));
    // Sondeo lanzado antes de la escritura que responde después, y una lectura de ayer.
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 3, 4));
    pilot.observePilotRewards(OWNER, rewards("2026-12-06", 3, 4, true));
    pilot.observePilotRewards(OWNER, rewards("2026-12-07", 4, 5, true));
    // Día siguiente sin cofre todavía: la racha sigue en 5 hasta ayer, no se perdió.
    pilot.observePilotRewards(OWNER, rewards("2026-12-08", 4, 5));
    expect((await sentEvents(pilot)).map((event) => event.name)).toEqual(["nivel_subido", "protocolo_completado"]);
  });

  it("isolates and drops only the event a 400 rejects, and keeps delivering the rest", async () => {
    online = false;
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    for (let i = 0; i < 4; i++) pilot.recordPilotEvent({ name: "cofre_abierto" }, `cofre:${i}`);
    const queued = JSON.parse(localStorage.getItem(Object.keys(localStorage)[0]) ?? "{}").events;
    const bad = queued[2].eventId;
    fetchMock.mockImplementation(async (_url, options) => {
      const events = JSON.parse(String(options?.body)).events as { eventId: string }[];
      return response(events.some((event) => event.eventId === bad) ? 400 : 204);
    });
    online = true;
    start(pilot);
    wake();
    await advance(1000);
    const batches = fetchMock.mock.calls.map((_, index) => request(index).body.events as { eventId: string }[]);
    // 4 (400) → 2 (204) → 2 (400) → 1 inválido (400, se descarta) → 1 (204).
    expect(batches.map((batch) => batch.length)).toEqual([4, 2, 2, 1, 1]);
    const accepted = batches.filter((batch) => !batch.some((event) => event.eventId === bad)).flat();
    expect(accepted.map((event) => event.eventId).sort())
      .toEqual(queued.map((event: { eventId: string }) => event.eventId).filter((id: string) => id !== bad).sort());
    expect(JSON.parse(localStorage.getItem(Object.keys(localStorage)[0]) ?? "{}").events).toEqual([]);
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:after");
    await advance();
    expect(request(fetchMock.mock.calls.length - 1).body.events.map((event: { name: string }) => event.name))
      .toEqual(["sos_activado"]);
  });

  it("keeps the queue on an unexpected 403 and retries later instead of stopping for good", async () => {
    fetchMock.mockImplementationOnce(async () => response(403));
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:1");
    start(pilot);
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    wake();
    await advance(29 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(2 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(request(1).body).toEqual(request(0).body);
  });

  it("makes room for a non-repeating event by evicting high-volume ones when the queue is full", async () => {
    online = false;
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    for (let i = 0; i < 100; i++) pilot.recordPilotEvent({ name: "ia_consulta", properties: { modulo: "wellness" } });
    pilot.recordPilotEvent({ name: "ia_consulta", properties: { modulo: "vitals" } });
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:1");
    const events = JSON.parse(localStorage.getItem(Object.keys(localStorage)[0]) ?? "{}").events as { name: string }[];
    expect(events).toHaveLength(100);
    expect(events.at(-1)?.name).toBe("sos_activado");
    expect(events.filter((event) => event.name === "ia_consulta")).toHaveLength(99);
  });

  it("honors a new acceptance from another tab after this tab withdrew", async () => {
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.setPilotAnalyticsConsent(OWNER, false);
    expect(pilot.hasPilotAnalyticsConsent(OWNER)).toBe(false);
    // Otra pestaña acepta de nuevo: nuevo consentId en el almacenamiento compartido.
    localStorage.setItem(`antares.pilot-analytics.v1.${encodeURIComponent(OWNER)}`, JSON.stringify({
      version: pilot.PILOT_ANALYTICS_CONSENT_VERSION, consentId: crypto.randomUUID(), acceptedAt: DATE,
      submissions: [], events: [], keys: [], batchLimit: 50, failures: 0, retryAt: 0, needsRefresh: false,
    }));
    expect(pilot.hasPilotAnalyticsConsent(OWNER)).toBe(true);
    pilot.recordPilotEvent({ name: "sos_activado" }, "sos:1");
    expect((await sentEvents(pilot)).map((event) => event.name)).toEqual(["sos_activado"]);
  });

  it("keeps the queue bounded and resumes capture after the server acknowledges", async () => {
    online = false;
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    for (let i = 0; i < 105; i++) pilot.recordPilotEvent({ name: "bateria_pregunta_mostrada" }, `bateria:a:${i}`);
    online = true;
    const events = await sentEvents(pilot);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect([request(0).body.events.length, request(1).body.events.length]).toEqual([50, 50]);
    expect(new Set(events.map((event) => event.eventId)).size).toBe(100);
    pilot.recordPilotEvent({ name: "bateria_pregunta_mostrada" }, "bateria:a:0");
    pilot.recordPilotEvent({ name: "bateria_completada" }, "bateria-fin:a");
    await advance();
    expect(request(fetchMock.mock.calls.length - 1).body.events.map((event: { name: string }) => event.name))
      .toEqual(["bateria_completada"]);
  });
});

describe("pilot analytics sign-up events", () => {
  const LATER = "2026-12-07T15:20:00.000Z";

  async function sent(pilot: Pilot) {
    start(pilot);
    wake();
    await advance();
    return fetchMock.mock.calls.flatMap((_, index) => request(index).body.events as { name: string; occurredAt: string }[]);
  }

  it("keeps the start on the device until the opt-in in the same flow, then sends it with its real time", async () => {
    const pilot = await moduleForTest();
    pilot.notePilotSignupStart(OWNER);
    vi.setSystemTime(new Date(LATER));
    pilot.notePilotSignupStart(OWNER);
    expect(await sent(pilot)).toEqual([]);
    expect(Object.keys(localStorage)).toEqual([`antares.pilot-analytics.signup.v1.${encodeURIComponent(OWNER)}`]);
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.recordPilotSignupCompleted(OWNER);
    pilot.recordPilotSignupCompleted(OWNER);
    await advance();
    const events = fetchMock.mock.calls.flatMap((_, index) => request(index).body.events as { name: string; occurredAt: string }[]);
    expect(events.map(({ name, occurredAt }) => ({ name, occurredAt }))).toEqual([
      { name: "registro_iniciado", occurredAt: DATE },
      { name: "registro_completado", occurredAt: expect.any(String) },
    ]);
    expect(Date.parse(events[1].occurredAt)).toBeGreaterThanOrEqual(Date.parse(LATER));
    const calls = fetchMock.mock.calls.length;
    pilot.notePilotSignupStart(OWNER);
    await advance();
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it("records the start immediately when the account already accepted", async () => {
    const pilot = await moduleForTest();
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotSignupStart(OWNER);
    expect((await sent(pilot)).map((event) => event.name)).toEqual(["registro_iniciado"]);
  });

  it("discards the pending start if the questionnaire is sent without opting in, and never measures it later", async () => {
    const pilot = await moduleForTest();
    pilot.notePilotSignupStart(OWNER);
    pilot.recordPilotSignupCompleted(OWNER);
    expect(JSON.stringify(localStorage)).not.toContain(DATE);
    pilot.setPilotAnalyticsConsent(OWNER, true);
    pilot.notePilotSignupStart(OWNER);
    expect(await sent(pilot)).toEqual([]);
  });

  it("expires an abandoned start, scopes it to the account, and clears it with local data", async () => {
    const pilot = await moduleForTest();
    pilot.notePilotSignupStart(OWNER);
    pilot.notePilotSignupStart(OTHER);
    expect(localStorage.getItem(`antares.pilot-analytics.signup.v1.${encodeURIComponent(OTHER)}`)).toBeNull();
    pilot.clearPilotAnalyticsData(OWNER);
    expect(localStorage.length).toBe(0);

    pilot.notePilotSignupStart(OWNER);
    vi.setSystemTime(new Date(Date.parse(DATE) + 31 * 24 * 60 * 60_000));
    pilot.setPilotAnalyticsConsent(OWNER, true);
    expect(await sent(pilot)).toEqual([]);
  });
});
