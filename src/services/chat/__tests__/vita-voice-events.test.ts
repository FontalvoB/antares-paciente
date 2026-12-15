import { afterEach, beforeEach, expect, it, vi } from "vitest";
import contract from "../../../../docs/contracts/vita-voice-events-v1.json";
import { endVoiceEvents, startVoiceEvents, voiceEvent, voiceStages } from "../vita-voice-events";

const mock = vi.hoisted(() => ({ token: "live" as string | null, owner: "a" }));
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => mock.token }));
vi.mock("../../../utils/sessionIdentity", () => ({ sessionUserId: () => mock.owner }));
vi.mock("../../../utils/apiBaseUrl", () => ({ getApiBaseUrl: () => "https://api.test" }));

const request = vi.fn<typeof fetch>();
const bodies = () => request.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
const codes = (body: { events: { stage: string; code: string }[] }) => body.events.map(e => `${e.stage}.${e.code}`);

beforeEach(() => {
  vi.useFakeTimers();
  mock.token = "live";
  mock.owner = "a";
  request.mockReset().mockImplementation(async () => new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", request);
});
afterEach(async () => {
  endVoiceEvents("user_closed");
  await vi.runAllTimersAsync();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("cada código existe en el contrato y la app puede emitirlo", () => {
  const stages: Record<string, { sources: string[]; ok: string[]; fail: string[] }> = contract.stages;
  for (const [stage, names] of Object.entries(voiceStages)) {
    expect(stages[stage].sources).toContain("app");
    expect([...stages[stage].ok, ...stages[stage].fail]).toEqual(expect.arrayContaining([...names]));
  }
});

it("sin sesión no envía nada", async () => {
  voiceEvent("card_shown", "shown");
  endVoiceEvents("user_closed");
  await vi.runAllTimersAsync();
  expect(request).not.toHaveBeenCalled();
});

it("agrupa, numera y solo envía nombres del catálogo", async () => {
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("gesture", "changed", { since: performance.now() - 120, screen: "wellness-diet", tool: "tap" });
  voiceEvent("gesture", "changed", { screen: "me duele la cabeza", tool: "type" });
  voiceEvent("card_shown", "shown", { tool: "record_water" });
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledOnce();
  const [url, init] = request.mock.calls[0];
  expect(url).toBe("https://api.test/api/v1/vita/me/voice/events");
  expect(init).toMatchObject({ method: "POST", headers: { Authorization: "Bearer live" } });
  const [body] = bodies();
  expect(Object.keys(body).sort()).toEqual(["events", "sessionId"]);
  expect(body.events).toEqual([
    { id: expect.any(String), stage: "gesture", code: "changed", seq: 0, elapsedMs: 120, screen: "wellness-diet", tool: "tap" },
    { id: expect.any(String), stage: "gesture", code: "changed", seq: 1 },
    { id: expect.any(String), stage: "card_shown", code: "shown", seq: 0, tool: "record_water" },
  ]);
});

it("el cierre llega aunque la cuenta ya no esté y usa la credencial de la llamada", async () => {
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("connection", "lost");
  endVoiceEvents("logout");
  mock.token = null;
  voiceEvent("gesture", "changed");
  await vi.runAllTimersAsync();
  expect(bodies().flatMap(codes)).toEqual(["connection.lost", "session_close.logout"]);
  expect(request.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer opened" });
});

it("no usa la credencial de otra cuenta", async () => {
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("connection", "connected");
  mock.owner = "b";
  await vi.runAllTimersAsync();
  expect(request.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer opened" });
});

it("reintenta con los mismos identificadores y abandona tras tres intentos", async () => {
  request.mockRejectedValueOnce(new TypeError("red")).mockResolvedValueOnce(new Response(null, { status: 503 }));
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("connection", "connected");
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledTimes(3);
  expect(new Set(bodies().map(body => body.events[0].id)).size).toBe(1);

  request.mockReset().mockRejectedValue(new TypeError("red"));
  voiceEvent("connection", "lost");
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledTimes(4);
  request.mockReset().mockResolvedValue(new Response(null, { status: 202 }));
  voiceEvent("gesture", "changed");
  await vi.runAllTimersAsync();
  expect(bodies().flatMap(codes)).toEqual(["gesture.changed"]);
});

it("con el registro apagado en el servidor deja de enviar", async () => {
  request.mockResolvedValue(new Response(null, { status: 404 }));
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("connection", "connected");
  await vi.runAllTimersAsync();
  voiceEvent("gesture", "changed");
  endVoiceEvents("user_closed");
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledOnce();
});

it("un rechazo del servidor no se repite y la memoria no crece sin red", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 400 }));
  startVoiceEvents("s1", "a", "opened");
  voiceEvent("connection", "connected");
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledOnce();
  for (let i = 0; i < 200; i++) voiceEvent("gesture", "changed");
  await vi.runAllTimersAsync();
  expect(bodies()[1].events).toHaveLength(50);
  expect(bodies()[1].events[49].seq).toBe(199);
});
