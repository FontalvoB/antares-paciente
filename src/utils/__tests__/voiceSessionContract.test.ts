import { afterEach, describe, expect, it, vi } from "vitest";
import { linkedVoiceSessionId, requestVoiceSession, revokeVoiceSession, voiceCloseCause, VoiceQuotaExceededError, voiceSessionStartOptions } from "../voiceApi";
vi.mock("../legalConsents", async original => ({ ...await original<object>(), requireLegalConsent: vi.fn().mockResolvedValue(undefined) }));

describe("contrato de sesión Vita", () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
  const session = { runtimeMode: "vita" as const, signedUrl: "wss://synthetic.invalid", agentId: "agent", conversationId: "conversation", threadId: "thread", sessionId: "session", sessionToken: "opaque-synthetic", expiresAt: new Date(Date.now() + 60_000).toISOString() };
  it("solo entrega el token reducido como variable secreta en modo vita", () => {
    expect(voiceSessionStartOptions(session, "thread")).toEqual({ signedUrl: session.signedUrl, dynamicVariables: { secret__vita_session_token: "opaque-synthetic" } });
    expect(voiceSessionStartOptions({ ...session, runtimeMode: "legacy" }, "thread")).toEqual({ signedUrl: session.signedUrl });
    expect(voiceSessionStartOptions({ signedUrl: session.signedUrl, agentId: "legacy" }, "thread")).toEqual({ signedUrl: session.signedUrl });
  });
  it.each(["en", "es"] as const)("Vita integral admite únicamente el override de idioma %s", language => {
    expect(voiceSessionStartOptions(session, "thread", language)).toEqual({
      signedUrl: session.signedUrl,
      dynamicVariables: { secret__vita_session_token: "opaque-synthetic" },
      overrides: { agent: { language } },
    });
  });
  it.each(["en", "es"] as const)("legacy conserva sus opciones exactas incluso con idioma %s", language => {
    expect(voiceSessionStartOptions({ ...session, runtimeMode: "legacy" }, "thread", language))
      .toEqual({ signedUrl: session.signedUrl });
    expect(voiceSessionStartOptions({ signedUrl: session.signedUrl, agentId: "legacy" }, "thread", language))
      .toEqual({ signedUrl: session.signedUrl });
  });
  it.each(["threadId", "sessionId", "sessionToken", "expiresAt", "conversationId"])("falla cerrado si falta %s", key => {
    expect(() => voiceSessionStartOptions({ ...session, [key]: undefined }, "thread")).toThrow();
  });
  it("rechaza expiración y cambio del hilo firmado", () => {
    expect(() => voiceSessionStartOptions({ ...session, expiresAt: new Date(0).toISOString() }, "thread")).toThrow();
    expect(() => voiceSessionStartOptions(session, "another-thread")).toThrow();
  });
  it("anuncia supportsVitaVoice sin enviar identidad ni transcript", async () => {
    localStorage.setItem("copp_access_token", `header.${btoa(JSON.stringify({ sub: "owner-a" }))}.signature`);
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(session), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await requestVoiceSession("es", "thread")).toMatchObject({ runtimeMode: "vita" });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ supportsVitaVoice: true, language: "es", threadId: "thread" });
  });
  it("el límite mensual de voz se propaga tipado y sin reintentar", async () => {
    localStorage.setItem("copp_access_token", `header.${btoa(JSON.stringify({ sub: "owner-a" }))}.signature`);
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "VITA_VOICE_QUOTA_EXCEEDED", remainingSeconds: 0 }), { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    await expect(requestVoiceSession("es", "thread")).rejects.toBeInstanceOf(VoiceQuotaExceededError);
    expect(fetch).toHaveBeenCalledOnce();
  });
  it.each([
    [429, "{}"], [429, "null"], [429, "Too many requests"], [429, JSON.stringify({ code: "RATE_LIMITED" })],
    [503, JSON.stringify({ code: "VITA_VOICE_QUOTA_EXCEEDED" })],
  ])("otro rechazo %s %s conserva la alternativa habitual", async (status, body) => {
    localStorage.setItem("copp_access_token", `header.${btoa(JSON.stringify({ sub: "owner-a" }))}.signature`);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));
    expect(await requestVoiceSession("es", "thread")).toBeNull();
  });
  it.each([120, null])("conserva remainingSeconds %s de una sesión emitida", async remainingSeconds => {
    localStorage.setItem("copp_access_token", `header.${btoa(JSON.stringify({ sub: "owner-a" }))}.signature`);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...session, remainingSeconds }), { status: 200 })));
    expect((await requestVoiceSession("es", "thread"))?.remainingSeconds).toBe(remainingSeconds);
  });
  it.each([undefined, "legacy"] as const)("admite legacy vinculado con modo %s sin transmitir token al SDK", runtimeMode => {
    const linked = { signedUrl: session.signedUrl, agentId: "legacy", runtimeMode, sessionId: "linked-id", threadId: "thread" };
    expect(linkedVoiceSessionId(linked, "thread")).toBe("linked-id");
    expect(voiceSessionStartOptions(linked, "thread")).toEqual({ signedUrl: session.signedUrl });
  });
  it("legacy sin metadatos o con solo hilo informativo continúa RAM", () => {
    const old = { signedUrl: session.signedUrl, agentId: "legacy" };
    expect(linkedVoiceSessionId(old, "thread")).toBeUndefined();
    expect(linkedVoiceSessionId({ ...old, threadId: "thread" }, "thread")).toBeUndefined();
    expect(voiceSessionStartOptions(old, "thread")).toEqual({ signedUrl: session.signedUrl });
  });
  it.each([{ sessionId: "id" }, { sessionId: "id", threadId: "another" }, { sessionId: "", threadId: "thread" }])("rechaza vínculo legacy incompleto o contradictorio: %j", binding => {
    expect(() => voiceSessionStartOptions({ signedUrl: session.signedUrl, agentId: "legacy", runtimeMode: "legacy", ...binding }, "thread")).toThrow();
  });
  it("el DELETE lleva el motivo en códigos y nunca el texto del proveedor", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const details = { reason: "error", message: "texto privado", closeReason: "texto privado", closeCode: 1008, context: { type: "close" } };
    await revokeVoiceSession("session-id", "token", voiceCloseCause(details));
    expect(fetch.mock.calls[0][0]).toMatch(/session-id\?reason=error&code=1008$/);
    expect(voiceCloseCause({ reason: "agent", context: { code: 1000 } })).toEqual({ reason: "agent", code: 1000 });
    expect(voiceCloseCause({ reason: "user" })).toEqual({ reason: "user" });
    expect(voiceCloseCause({ reason: "texto privado" })).toBeUndefined();
    expect(voiceCloseCause()).toBeUndefined();
  });
  it("DELETE conserva JWT original tras cambiar cuenta y no refresca con la cuenta nueva", async () => {
    localStorage.setItem("copp_access_token", "new-account-token");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    expect(await revokeVoiceSession("session-id", "original-owner-token")).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toContain("/api/v1/chat/voice/session/session-id");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "DELETE", headers: { Authorization: "Bearer original-owner-token" } });
    expect(await revokeVoiceSession("session-id", null)).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });
});
