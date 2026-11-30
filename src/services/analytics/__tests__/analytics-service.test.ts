/**
 * Tests del cliente de analítica + cola offline (KAN-177).
 *
 * Se mockea `apiFetch` (frontera al Gateway) y la identidad de sesión; se usa
 * el `localStorage` real de happy-dom. Cobertura: forma exacta del payload
 * (validada contra un port independiente del parser del servidor), cola por
 * cuenta, cubo anónimo, dedupe por `eventId` y `onceKey`, batching ≤50/≤32 KiB,
 * reintento con mismos UUID/timestamp, partición ante 400, 429, descartes y
 * límites de crecimiento.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.fn();
const session = { token: null as string | null, broken: false };

vi.mock("../../../utils/apiClient", () => ({
  ApiError: class ApiError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly errorType: "TIMEOUT" | "network" | "server" | "business";
    constructor(opts: {
      message: string;
      status?: number;
      code?: string;
      errorType?: "TIMEOUT" | "network" | "server" | "business";
    }) {
      super(opts.message);
      this.status = opts.status ?? 0;
      this.code = opts.code;
      this.errorType = opts.errorType ?? "server";
    }
  },
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));
vi.mock("../../../utils/authApi", () => ({
  getAccessToken: () => {
    if (session.broken) throw new Error("almacén de sesión ilegible");
    return session.token;
  },
}));
// El token del test ES el id de usuario: aísla la cola de la decodificación JWT.
vi.mock("../../../utils/sessionIdentity", () => ({
  sessionUserId: (token: string | null) => token,
}));

import { ApiError } from "../../../utils/apiClient";
import {
  ANALYTICS_ANON_TTL_MS,
  ANALYTICS_MAX_EVENTS_PER_ACCOUNT,
  ANALYTICS_RATE_LIMIT_WAIT_MS,
  ANALYTICS_STORAGE_KEY,
  ANALYTICS_TTL_MS,
  __readAnalyticsStateForTests,
  __resetAnalyticsForTests,
  buildBatch,
  claimAnonymousEvents,
  computeAnalyticsBackoffMs,
  flushAnalytics,
  pendingAnalyticsCount,
  track,
} from "../analytics-service";
import {
  ALL_EVENT_NAMES,
  ANALYTICS_BATCH_ENDPOINT,
  MAX_BATCH_BYTES,
  isUuidV4,
  newEventId,
  toWireEvent,
} from "../contract";
import type { AnalyticsEventInput, WireBatch } from "../contract";
import { serverAccepts } from "./server-mirror";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const T0 = new Date("2026-11-30T15:00:00.000Z");

type Sent = {
  path: string;
  options: { method: string; body: WireBatch; expectedUserId: string };
};
const sent = (): Sent[] =>
  apiFetchMock.mock.calls.map(([path, options]) => ({ path, options }) as Sent);
const lastBody = (): WireBatch => sent().at(-1)!.options.body;

const networkError = () =>
  new ApiError({ message: "net", errorType: "network" });
const httpError = (status: number, code?: string) =>
  new ApiError({
    message: `http ${status}`,
    status,
    code,
    errorType: status >= 500 ? "server" : "business",
  });

/** Avanza el reloj más allá de cualquier espera entre lotes. */
const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(T0);
  localStorage.clear();
  __resetAnalyticsForTests();
  apiFetchMock.mockReset();
  apiFetchMock.mockResolvedValue(undefined);
  session.token = USER_A;
  session.broken = false;
});

afterEach(() => {
  __resetAnalyticsForTests();
  vi.useRealTimers();
});

describe("contrato del cable", () => {
  it("expone exactamente los 16 eventos del contrato", () => {
    expect(new Set(ALL_EVENT_NAMES).size).toBe(16);
  });

  it("genera UUID v4 válidos y únicos", () => {
    const ids = new Set(Array.from({ length: 500 }, newEventId));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(isUuidV4(id)).toBe(true);
  });

  it("construye solo eventId/name/occurredAt/properties y omite properties vacías", () => {
    const base = { eventId: newEventId(), occurredAt: T0.toISOString() };
    expect(
      Object.keys(toWireEvent({ ...base, name: "sos_activado" })!),
    ).toEqual(["eventId", "name", "occurredAt"]);
    expect(
      toWireEvent({ ...base, name: "sos_activado", properties: {} }),
    ).not.toHaveProperty("properties");
    const step = toWireEvent({
      ...base,
      name: "paso_completado",
      properties: { paso: "vitals" },
    })!;
    expect(Object.keys(step)).toEqual([
      "eventId",
      "name",
      "occurredAt",
      "properties",
    ]);
    expect(step.properties).toEqual({ paso: "vitals" });
  });

  it.each([
    [
      "dimensión extra",
      { name: "paso_completado", properties: { paso: "vitals", valor: "80" } },
    ],
    [
      "paso fuera de vocabulario",
      { name: "paso_completado", properties: { paso: "running" } },
    ],
    [
      "origen inválido",
      {
        name: "medicion_registrada",
        properties: { tipo: "weight", origen: "fitbit" },
      },
    ],
    [
      "módulo inválido",
      { name: "ia_consulta", properties: { modulo: "chat" } },
    ],
    [
      "properties en evento sin dimensiones",
      { name: "sos_activado", properties: { pantalla: "home" } },
    ],
    ["dimensionado sin properties", { name: "ia_consulta" }],
    ["evento desconocido", { name: "login" }],
  ])("rechaza %s", (_label, event) => {
    expect(
      toWireEvent(
        { eventId: newEventId(), occurredAt: T0.toISOString(), ...event },
        T0.getTime(),
      ),
    ).toBeNull();
  });

  it("rechaza ids que no son v4 y fechas fuera de la ventana del servidor", () => {
    const ok = {
      name: "sos_activado",
      eventId: newEventId(),
      occurredAt: T0.toISOString(),
    };
    expect(
      toWireEvent({ ...ok, eventId: "11111111-1111-1111-8111-111111111111" }),
    ).toBeNull();
    expect(
      toWireEvent({ ...ok, occurredAt: "2026-11-30T15:00:00+00:00" }),
    ).toBeNull();
    expect(
      toWireEvent({ ...ok, occurredAt: "2019-12-31T23:59:59.000Z" }),
    ).toBeNull();
    expect(
      toWireEvent(
        {
          ...ok,
          occurredAt: new Date(T0.getTime() + 6 * 60_000).toISOString(),
        },
        T0.getTime(),
      ),
    ).toBeNull();
    expect(
      toWireEvent(
        {
          ...ok,
          occurredAt: new Date(T0.getTime() + 4 * 60_000).toISOString(),
        },
        T0.getTime(),
      ),
    ).not.toBeNull();
  });
});

describe("captura y cola por cuenta", () => {
  it("encola con UUID v4 y occurredAt UTC y envía el lote con la forma exacta", async () => {
    expect(
      track({ name: "paso_completado", properties: { paso: "nutrition" } }),
    ).toBe(true);
    expect(track({ name: "cofre_abierto" })).toBe(true);
    expect(await flushAnalytics()).toBe("sent");

    const [call] = sent();
    expect(call.path).toBe(ANALYTICS_BATCH_ENDPOINT);
    expect(call.options.method).toBe("POST");
    expect(call.options.expectedUserId).toBe(USER_A);
    expect(Object.keys(call.options.body)).toEqual(["events"]);
    expect(call.options.body.events.map((e) => e.name)).toEqual([
      "paso_completado",
      "cofre_abierto",
    ]);
    for (const event of call.options.body.events) {
      expect(isUuidV4(event.eventId)).toBe(true);
      expect(event.occurredAt).toBe(T0.toISOString());
    }
    expect(serverAccepts(JSON.stringify(call.options.body), T0)).toBe(true);
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("nunca envía campos fuera del contrato aunque el llamador los pase", async () => {
    const sneaky = {
      name: "paso_completado",
      properties: { paso: "vitals", email: "x@y.z" },
    } as unknown as AnalyticsEventInput;
    expect(track(sneaky)).toBe(false);
    const extraTop = {
      name: "sos_activado",
      nombre: "Ana",
    } as unknown as AnalyticsEventInput;
    expect(track(extraTop)).toBe(true);
    await flushAnalytics();
    expect(JSON.stringify(lastBody())).not.toContain("Ana");
    expect(Object.keys(lastBody().events[0])).toEqual([
      "eventId",
      "name",
      "occurredAt",
    ]);
  });

  it("sin sesión solo admite registro_iniciado (cubo anónimo)", () => {
    session.token = null;
    expect(track({ name: "registro_iniciado" })).toBe(true);
    expect(track({ name: "sos_activado" })).toBe(false);
    expect(__readAnalyticsStateForTests().buckets.anon).toHaveLength(1);
  });

  it("liga el inicio anónimo a la cuenta activada en el mismo flujo", async () => {
    session.token = null;
    track({ name: "registro_iniciado" });
    session.token = USER_A;
    claimAnonymousEvents();
    track({ name: "registro_completado" });
    await flushAnalytics();
    expect(lastBody().events.map((e) => e.name)).toEqual([
      "registro_iniciado",
      "registro_completado",
    ]);
    expect(sent()[0].options.expectedUserId).toBe(USER_A);
  });

  it("un login que no viene de la activación descarta el inicio anónimo", async () => {
    session.token = null;
    track({ name: "registro_iniciado" });
    session.token = USER_B;
    track({ name: "sos_activado" });
    await flushAnalytics();
    expect(lastBody().events.map((e) => e.name)).toEqual(["sos_activado"]);
    expect(__readAnalyticsStateForTests().buckets.anon).toBeUndefined();
  });

  it("no transfiere eventos entre cuentas", async () => {
    track({ name: "nivel_subido" });
    session.token = USER_B;
    track({ name: "racha_perdida" });
    await flushAnalytics();
    expect(sent()[0].options.expectedUserId).toBe(USER_B);
    expect(lastBody().events.map((e) => e.name)).toEqual(["racha_perdida"]);
    expect(__readAnalyticsStateForTests().buckets[USER_A]).toHaveLength(1);
  });

  it("onceKey captura un hecho una sola vez por cuenta", () => {
    expect(
      track(
        { name: "protocolo_completado" },
        { onceKey: "protocolo:2026-11-30" },
      ),
    ).toBe(true);
    expect(
      track(
        { name: "protocolo_completado" },
        { onceKey: "protocolo:2026-11-30" },
      ),
    ).toBe(false);
    session.token = USER_B;
    expect(
      track(
        { name: "protocolo_completado" },
        { onceKey: "protocolo:2026-11-30" },
      ),
    ).toBe(true);
  });

  it("acota el crecimiento: desaloja lo más viejo y purga por TTL", () => {
    for (let i = 0; i < ANALYTICS_MAX_EVENTS_PER_ACCOUNT + 20; i++)
      track({ name: "sos_activado" });
    expect(pendingAnalyticsCount()).toBe(ANALYTICS_MAX_EVENTS_PER_ACCOUNT);
    pass(ANALYTICS_TTL_MS + 1);
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("el cubo anónimo caduca en 24 h", () => {
    session.token = null;
    track({ name: "registro_iniciado" });
    pass(ANALYTICS_ANON_TTL_MS + 1);
    session.token = USER_A;
    claimAnonymousEvents();
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("descarta entradas corruptas del almacenamiento sin romper el lote", async () => {
    track({ name: "sos_activado" });
    const state = JSON.parse(localStorage.getItem(ANALYTICS_STORAGE_KEY)!);
    state.buckets[USER_A].push({
      eventId: "no-uuid",
      name: "sos_activado",
      occurredAt: T0.toISOString(),
      queuedAt: T0.getTime(),
    });
    localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(state));
    __resetAnalyticsForTests();
    await flushAnalytics();
    expect(lastBody().events).toHaveLength(1);
    expect(serverAccepts(JSON.stringify(lastBody()), T0)).toBe(true);
  });
});

describe("batching", () => {
  it("parte la cola en lotes de ≤50 y respeta el intervalo entre lotes", async () => {
    for (let i = 0; i < 120; i++) track({ name: "bateria_pregunta_mostrada" });
    expect(await flushAnalytics()).toBe("sent");
    expect(lastBody().events).toHaveLength(50);
    expect(await flushAnalytics()).toBe("waiting");
    pass(7_000);
    await flushAnalytics();
    pass(7_000);
    await flushAnalytics();
    expect(sent().map((call) => call.options.body.events.length)).toEqual([
      50, 50, 20,
    ]);
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("nunca supera el tope de bytes ni repite un eventId dentro del lote", () => {
    const id = newEventId();
    const events = [
      { eventId: id, name: "sos_activado", occurredAt: T0.toISOString() },
      { eventId: id, name: "sos_activado", occurredAt: T0.toISOString() },
      ...Array.from({ length: 80 }, () => ({
        eventId: newEventId(),
        name: "medicion_registrada",
        occurredAt: T0.toISOString(),
        properties: { tipo: "blood_pressure", origen: "health_connect" },
      })),
    ];
    const { batch } = buildBatch(events, 50, T0.getTime());
    expect(batch.events).toHaveLength(50);
    expect(new Set(batch.events.map((e) => e.eventId)).size).toBe(50);
    expect(
      new TextEncoder().encode(JSON.stringify(batch)).length,
    ).toBeLessThanOrEqual(MAX_BATCH_BYTES);
    expect(serverAccepts(JSON.stringify(batch), T0)).toBe(true);
  });
});

describe("reintentos y descartes", () => {
  it("ante red caída conserva el lote y reenvía los MISMOS eventId y occurredAt", async () => {
    track({ name: "sos_activado" });
    track({ name: "ia_consulta", properties: { modulo: "vitals" } });
    apiFetchMock.mockRejectedValueOnce(networkError());
    expect(await flushAnalytics()).toBe("retry");
    const first = JSON.stringify(lastBody());
    expect(pendingAnalyticsCount()).toBe(2);

    expect(await flushAnalytics()).toBe("waiting");
    pass(computeAnalyticsBackoffMs(1, () => 1) + 1);
    expect(await flushAnalytics()).toBe("sent");
    expect(JSON.stringify(lastBody())).toBe(first);
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("no envía sin red y conserva la cola", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    track({ name: "sos_activado" });
    expect(await flushAnalytics()).toBe("offline");
    expect(apiFetchMock).not.toHaveBeenCalled();
    expect(pendingAnalyticsCount()).toBe(1);
    online.mockRestore();
  });

  it("429 espera al menos 60 s", async () => {
    track({ name: "sos_activado" });
    apiFetchMock.mockRejectedValueOnce(httpError(429));
    expect(await flushAnalytics()).toBe("retry");
    pass(ANALYTICS_RATE_LIMIT_WAIT_MS - 1_000);
    expect(await flushAnalytics()).toBe("waiting");
    pass(2_000);
    expect(await flushAnalytics()).toBe("sent");
  });

  it("5xx y 401 son reintentables", async () => {
    track({ name: "sos_activado" });
    apiFetchMock
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(401));
    expect(await flushAnalytics()).toBe("retry");
    pass(10 * 60_000);
    expect(await flushAnalytics()).toBe("retry");
    pass(10 * 60_000);
    expect(await flushAnalytics()).toBe("sent");
  });

  it("ante 400 parte el lote por mitades y descarta solo el evento aislado inválido", async () => {
    for (let i = 0; i < 4; i++) track({ name: "sos_activado" });
    const poison = __readAnalyticsStateForTests().buckets[USER_A][3].eventId;
    apiFetchMock.mockImplementation(
      async (_path: string, options: { body: WireBatch }) => {
        if (options.body.events.some((e) => e.eventId === poison))
          throw httpError(400, "invalid_analytics_batch");
      },
    );
    for (let i = 0; i < 6 && pendingAnalyticsCount() > 0; i++) {
      await flushAnalytics();
      pass(7_000);
    }
    expect(sent().map((call) => call.options.body.events.length)).toEqual([
      // 4 falla → mitades; tras un éxito el límite se reabre y vuelve a partir.
      4, 2, 2, 1, 1,
    ]);
    const accepted = sent().filter(
      (call) => !call.options.body.events.some((e) => e.eventId === poison),
    );
    expect(accepted.flatMap((call) => call.options.body.events)).toHaveLength(
      3,
    );
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("403 descarta el lote (no reintentable)", async () => {
    track({ name: "sos_activado" });
    apiFetchMock.mockRejectedValueOnce(httpError(403));
    expect(await flushAnalytics()).toBe("dropped");
    expect(pendingAnalyticsCount()).toBe(0);
  });

  it("si cambia la cuenta durante el envío conserva la cola de la original", async () => {
    track({ name: "sos_activado" });
    apiFetchMock.mockRejectedValueOnce(httpError(401, "SESSION_CHANGED"));
    expect(await flushAnalytics()).toBe("session-changed");
    expect(pendingAnalyticsCount()).toBe(1);
  });

  it("el despacho es single-flight", async () => {
    track({ name: "sos_activado" });
    let release!: () => void;
    apiFetchMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const first = flushAnalytics();
    expect(await flushAnalytics()).toBe("busy");
    release();
    expect(await first).toBe("sent");
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it("el backoff crece exponencialmente con tope de 5 min", () => {
    expect(computeAnalyticsBackoffMs(0, () => 0)).toBe(2_000);
    expect(computeAnalyticsBackoffMs(3, () => 0)).toBe(16_000);
    expect(computeAnalyticsBackoffMs(20, () => 0)).toBe(5 * 60_000);
  });
});

describe("robustez", () => {
  it("si la sesión es ilegible no lanza ni rompe el flujo del llamador", async () => {
    session.broken = true;
    expect(() => track({ name: "sos_activado" })).not.toThrow();
    expect(() => claimAnonymousEvents()).not.toThrow();
    await expect(flushAnalytics()).resolves.toBe("no-session");
    expect(pendingAnalyticsCount()).toBe(0);
  });
});

describe("flag de configuración", () => {
  it("VITE_ANALYTICS_ENABLED=false no captura ni envía", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_ANALYTICS_ENABLED", "false");
    const disabled = await import("../analytics-service");
    expect(disabled.ANALYTICS_ENABLED).toBe(false);
    expect(disabled.track({ name: "sos_activado" })).toBe(false);
    expect(await disabled.flushAnalytics()).toBe("disabled");
    vi.unstubAllEnvs();
  });
});
