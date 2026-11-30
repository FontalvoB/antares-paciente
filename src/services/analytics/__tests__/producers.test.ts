/**
 * Tests de los productores (KAN-177): mapeo dominio → vocabulario del
 * contrato, "llega una vez" vía onceKey y transiciones de nivel/racha. El
 * último test arma un lote con los 16 eventos y lo valida contra el port
 * independiente del parser del servidor (evidencia del entregable 4).
 */
import { writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.fn();
const session = {
  token: "33333333-3333-4333-8333-333333333333" as string | null,
};

vi.mock("../../../utils/apiClient", () => ({
  ApiError: class ApiError extends Error {},
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));
vi.mock("../../../utils/authApi", () => ({
  getAccessToken: () => session.token,
}));
vi.mock("../../../utils/sessionIdentity", () => ({
  sessionUserId: (token: string | null) => token,
}));

import {
  __readAnalyticsStateForTests,
  __resetAnalyticsForTests,
  buildBatch,
  analyticsOwner,
  claimAnonymousEvents,
  flushAnalytics,
  newActivationAttemptId,
  track,
} from "../analytics-service";
import type { WireBatch } from "../contract";
import {
  observeJourneyGeneration,
  observeProtocolProgress,
  trackAiConsult,
  trackAppleSync,
  trackBleDayRecorded,
  trackHealthDayRecorded,
  trackManualWeight,
  trackProtocolCompleted,
  trackProtocolStep,
  trackVitalRecorded,
  vitaModulo,
} from "../producers";
import { serverAccepts } from "./server-mirror";

const ACCOUNT = "33333333-3333-4333-8333-333333333333";
const queued = () =>
  (__readAnalyticsStateForTests().buckets[ACCOUNT] ?? []).map(
    ({ name, properties }) => ({ name, properties }),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-11-30T15:00:00.000Z"));
  localStorage.clear();
  __resetAnalyticsForTests();
  apiFetchMock.mockReset().mockResolvedValue(undefined);
  session.token = ACCOUNT;
});

afterEach(() => {
  __resetAnalyticsForTests();
  vi.useRealTimers();
});

describe("protocolo diario", () => {
  it("mapea los pasos 1–4 a `paso` y el cofre a cofre_abierto, una vez por día", () => {
    trackProtocolStep("2026-11-30", "exercise");
    trackProtocolStep("2026-11-30", "diet");
    trackProtocolStep("2026-11-30", "vitals");
    trackProtocolStep("2026-11-30", "emotional");
    trackProtocolStep("2026-11-30", "chest");
    trackProtocolStep("2026-11-30", "diet");
    trackProtocolStep("2026-11-30", "chest");
    trackProtocolStep("2026-11-30", "desconocido");
    expect(queued()).toEqual([
      { name: "paso_completado", properties: { paso: "exercise" } },
      { name: "paso_completado", properties: { paso: "nutrition" } },
      { name: "paso_completado", properties: { paso: "vitals" } },
      { name: "paso_completado", properties: { paso: "mindfulness" } },
      { name: "cofre_abierto", properties: undefined },
    ]);
  });

  it("protocolo_completado una vez por fecha local", () => {
    trackProtocolCompleted("2026-11-30");
    trackProtocolCompleted("2026-11-30");
    trackProtocolCompleted("2026-12-01");
    expect(queued().map((e) => e.name)).toEqual([
      "protocolo_completado",
      "protocolo_completado",
    ]);
  });
});

describe("nivel y racha", () => {
  const snap = (level: number, streak: number, localDate = "2026-11-30") => ({
    level,
    streak,
    today: { localDate },
  });

  it("la primera observación solo fija la línea base", () => {
    observeProtocolProgress(ACCOUNT, snap(3, 0));
    expect(queued()).toEqual([]);
  });

  it("emite nivel_subido al subir y no al repetir ni retroceder", () => {
    observeProtocolProgress(ACCOUNT, snap(1, 2));
    observeProtocolProgress(ACCOUNT, snap(2, 2));
    observeProtocolProgress(ACCOUNT, snap(2, 3));
    observeProtocolProgress(ACCOUNT, snap(1, 3));
    observeProtocolProgress(ACCOUNT, snap(2, 3));
    expect(queued().map((e) => e.name)).toEqual(["nivel_subido"]);
  });

  it("emite racha_perdida solo en la transición >0 → 0", () => {
    observeProtocolProgress(ACCOUNT, snap(1, 4));
    observeProtocolProgress(ACCOUNT, snap(1, 0, "2026-12-02"));
    observeProtocolProgress(ACCOUNT, snap(1, 0, "2026-12-02"));
    observeProtocolProgress(ACCOUNT, snap(1, 0, "2026-12-03"));
    expect(queued().map((e) => e.name)).toEqual(["racha_perdida"]);
  });
});

describe("mediciones, salud e IA", () => {
  it("mapea métricas y orígenes de signos vitales sin valores", () => {
    trackVitalRecorded("bloodPressure", "manual");
    trackVitalRecorded("oxygen", "watch");
    trackVitalRecorded("heartRate", "apple");
    trackVitalRecorded("inventada", "manual");
    trackManualWeight();
    expect(queued()).toEqual([
      {
        name: "medicion_registrada",
        properties: { tipo: "blood_pressure", origen: "manual" },
      },
      {
        name: "medicion_registrada",
        properties: { tipo: "spo2", origen: "ble" },
      },
      {
        name: "medicion_registrada",
        properties: { tipo: "heart_rate", origen: "apple_health" },
      },
      {
        name: "medicion_registrada",
        properties: { tipo: "weight", origen: "manual" },
      },
    ]);
  });

  it("Salud y BLE cuentan una medición por día y tipo aunque se re-sincronice", () => {
    trackHealthDayRecorded("apple-health", "2026-11-29", ["steps", "sleep"]);
    trackHealthDayRecorded("apple-health", "2026-11-29", ["steps", "sleep"]);
    trackHealthDayRecorded("health-connect", "2026-11-29", ["steps"]);
    trackBleDayRecorded("2026-11-29", ["steps"]);
    trackBleDayRecorded("2026-11-29", ["steps"]);
    expect(queued().map((e) => e.properties)).toEqual([
      { tipo: "steps", origen: "apple_health" },
      { tipo: "sleep", origen: "apple_health" },
      { tipo: "steps", origen: "health_connect" },
      { tipo: "steps", origen: "ble" },
    ]);
  });

  it("sync de Apple: como máximo un ok y un error por hora", () => {
    trackAppleSync(true);
    trackAppleSync(true);
    trackAppleSync(false);
    vi.setSystemTime(new Date("2026-11-30T16:00:00.000Z"));
    trackAppleSync(true);
    expect(queued().map((e) => e.name)).toEqual([
      "sync_apple_ok",
      "sync_apple_error",
      "sync_apple_ok",
    ]);
  });

  it("mapea el módulo de Vita al vocabulario de ia_consulta", () => {
    expect(vitaModulo("diet")).toBe("nutrition");
    expect(vitaModulo("exercise")).toBe("exercise");
    expect(vitaModulo("vitals")).toBe("vitals");
    expect(vitaModulo("home")).toBe("wellness");
    expect(vitaModulo(undefined)).toBe("wellness");
  });
});

describe("dueño capturado antes del await (hallazgo 2)", () => {
  it("una medición guardada para A no se atribuye a B tras cambiar de cuenta", () => {
    const owner = analyticsOwner();
    session.token = "44444444-4444-4444-8444-444444444444";
    trackVitalRecorded("weight", "manual", { owner });
    trackManualWeight({ owner });
    trackAiConsult("vitals", { owner });
    trackProtocolStep("2026-11-30", "diet", { owner });
    trackProtocolCompleted("2026-11-30", { owner });
    trackHealthDayRecorded("health-connect", "2026-11-30", ["steps"], { owner });
    trackBleDayRecorded("2026-11-30", ["sleep"], { owner });
    trackAppleSync(true, new Date(), { owner });
    expect(__readAnalyticsStateForTests().buckets).toEqual({});
  });

  it("nivel y racha usan la cuenta observada como dueño", () => {
    const snap = (level: number, streak: number) => ({
      level,
      streak,
      today: { localDate: "2026-11-30" },
    });
    observeProtocolProgress(ACCOUNT, snap(1, 2));
    session.token = "44444444-4444-4444-8444-444444444444";
    observeProtocolProgress(ACCOUNT, snap(2, 0));
    expect(__readAnalyticsStateForTests().buckets).toEqual({});
  });
});

describe("plan del recorrido de pago (hallazgo 4)", () => {
  it("emite plan_generado al encontrar lista, tras reabrir la app, una generación vista preparándose", () => {
    observeJourneyGeneration(ACCOUNT, { generationId: "g1", status: "running" });
    // Cierre de la app: se pierde todo estado de memoria y de componente.
    __resetAnalyticsForTests();
    observeJourneyGeneration(ACCOUNT, { generationId: "g1", status: "ready" });
    observeJourneyGeneration(ACCOUNT, { generationId: "g1", status: "ready" });
    expect(queued()).toEqual([{ name: "plan_generado", properties: undefined }]);
  });

  it("no cuenta un plan que solo se vio ya listo ni el de otra cuenta", () => {
    observeJourneyGeneration(ACCOUNT, { generationId: "viejo", status: "ready" });
    observeJourneyGeneration("55555555-5555-4555-8555-555555555555", {
      generationId: "g2",
      status: "pending",
    });
    observeJourneyGeneration(ACCOUNT, { generationId: "g2", status: "ready" });
    expect(queued()).toEqual([]);
  });

  it("una generación fallida que se reintenta cuenta al quedar lista", () => {
    observeJourneyGeneration(ACCOUNT, { generationId: "g3", status: "pending" });
    observeJourneyGeneration(ACCOUNT, { generationId: "g3", status: "failed" });
    observeJourneyGeneration(ACCOUNT, { generationId: "g3", status: "ready" });
    expect(queued()).toEqual([]);
    observeJourneyGeneration(ACCOUNT, { generationId: "g3", status: "pending" });
    observeJourneyGeneration(ACCOUNT, { generationId: "g3", status: "ready" });
    expect(queued()).toHaveLength(1);
  });
});

describe("lote de evidencia", () => {
  it("los 16 eventos producidos forman un lote que el servidor acepta", async () => {
    session.token = null;
    const attempt = newActivationAttemptId();
    track({ name: "registro_iniciado" }, { attemptId: attempt });
    session.token = ACCOUNT;
    claimAnonymousEvents(attempt);
    track({ name: "registro_completado" });
    track({ name: "objetivo_elegido" });
    track({ name: "plan_generado" });
    trackProtocolStep("2026-11-30", "diet");
    trackProtocolStep("2026-11-30", "chest");
    trackProtocolCompleted("2026-11-30");
    track({ name: "bateria_pregunta_mostrada" });
    track({ name: "bateria_completada" });
    trackHealthDayRecorded("apple-health", "2026-11-29", ["steps"]);
    trackAppleSync(true);
    trackAppleSync(false);
    trackAiConsult(vitaModulo("vitals"));
    track({ name: "sos_activado" });
    observeProtocolProgress(ACCOUNT, {
      level: 1,
      streak: 3,
      today: { localDate: "2026-11-29" },
    });
    observeProtocolProgress(ACCOUNT, {
      level: 2,
      streak: 0,
      today: { localDate: "2026-11-30" },
    });

    await flushAnalytics();
    const body = apiFetchMock.mock.calls[0][1].body as WireBatch;
    const json = JSON.stringify(body);
    expect(new Set(body.events.map((e) => e.name)).size).toBe(16);
    expect(serverAccepts(json, new Date())).toBe(true);
    // Ningún dato personal ni clínico en el cable.
    expect(json).not.toMatch(
      /@|nombre|email|phone|cedula|document|kg|mmhg|\d{2,3}\/\d{2,3}/i,
    );
    // Coherencia con el constructor puro.
    expect(buildBatch(body.events).batch).toEqual(body);
    if (process.env.ANALYTICS_EVIDENCE_OUT)
      writeFileSync(
        process.env.ANALYTICS_EVIDENCE_OUT,
        JSON.stringify(body, null, 2),
      );
  });
});
