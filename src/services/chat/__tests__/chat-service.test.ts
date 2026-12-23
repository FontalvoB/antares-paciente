/**
 * Tests unitarios del servicio modular de chat (Fase 9, móvil).
 *
 * Se mockea `apiFetch` (frontera tipada hacia el Gateway) en vez del `fetch`
 * global: el servicio delega auth/timeout/refresh/ProblemDetails al cliente
 * compartido y solo mapea 502/503 a mensaje amigable. Cobertura: éxito,
 * validación local, 401 sesión inválida (se propaga) y 502/503 (mensaje
 * amigable en español).
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
vi.mock("../../../utils/legalConsents", async (original) => ({
  ...(await original<object>()),
  requireLegalConsent: vi.fn().mockResolvedValue(undefined),
}));

const apiFetchMock = vi.fn();

vi.mock("../../../utils/apiClient", () => ({
  ApiError: class ApiError extends Error {
    readonly status: number;
    readonly title?: string;
    readonly detail?: string;
    readonly code?: string;
    readonly correlationId?: string;
    readonly errors?: Record<string, string[]>;
    readonly errorType: "TIMEOUT" | "network" | "server" | "business";
    constructor(opts: {
      message: string;
      status?: number;
      title?: string;
      detail?: string;
      code?: string;
      correlationId?: string;
      errors?: Record<string, string[]>;
      errorType?: "TIMEOUT" | "network" | "server" | "business";
    }) {
      super(opts.message);
      this.name = "ApiError";
      this.status = opts.status ?? 0;
      this.title = opts.title;
      this.detail = opts.detail;
      this.code = opts.code;
      this.correlationId = opts.correlationId;
      this.errors = opts.errors;
      this.errorType = opts.errorType ?? "server";
    }
  },
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

import { ApiError } from "../../../utils/apiClient";
import {
  CHAT_UNAVAILABLE_MESSAGE,
  fetchThreadHistory,
  reportChatReply,
  sendChatFeedback,
  sendChatMessage,
} from "../chat-service";

describe("Vita — POST /api/v1/chat/stream", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("usa el gateway, pinta fragmentos y devuelve la respuesta canónica", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(
      'event: message\ndata: {"type":"token","content":"Hola"}\n\n' +
      'event: done\ndata: {"thread_id":"server-thread","answer":"Hola, soy Vita."}\n\n',
      { headers: { "Content-Type": "text/event-stream" } },
    ));
    vi.stubGlobal("fetch", fetch);
    const onToken = vi.fn();
    const result = await sendChatMessage(" Hola ", "", "es", [], undefined, {
      omitThreadId: true,
      moduleContext: { module: "home", summary: { day: 1 } },
      onToken,
    });
    const [url, request] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/chat\/stream$/);
    expect(request.headers.Accept).toBe("text/event-stream");
    expect(JSON.parse(request.body)).toEqual({
      message: "Hola", supportsVita: true, language: "es", moduleContext: { module: "home", summary: { day: 1 } },
    });
    expect(onToken).toHaveBeenCalledWith("Hola");
    expect(result).toMatchObject({ reply: "Hola, soy Vita.", threadId: "server-thread" });
  });

  it("avisa al recibir JSON en la ruta SSE sin repetir la petición", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ answer: "Completa" }));
    vi.stubGlobal("fetch", fetch);
    const onBuffered = vi.fn();
    const result = await sendChatMessage("Hola", "", "es", [], undefined, {
      omitThreadId: true, onToken: vi.fn(), onBuffered,
    });
    expect(result.answer).toBe("Completa");
    expect(fetch).toHaveBeenCalledOnce();
    expect(onBuffered).toHaveBeenCalledOnce();
  });

  it("conserva el error tipado de un turno que se corta después de emitir texto", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(
      'event: message\ndata: {"type":"token","content":"Hola"}\n\n',
      { headers: { "Content-Type": "text/event-stream" } },
    ));
    vi.stubGlobal("fetch", fetch);
    await expect(sendChatMessage("Hola", "", "es", [], undefined, { omitThreadId: true, onToken: vi.fn() }))
      .rejects.toMatchObject({ code: "CHAT_STREAM_INTERRUPTED" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("sendChatMessage — POST /api/v1/chat", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("envía message + threadId y devuelve la respuesta del bot", async () => {
    apiFetchMock.mockResolvedValue({
      reply: "Hola, soy Antares AI.",
      threadId: "thread-1",
      executionId: "exec-1",
      agent: "clinico",
    });
    const result = await sendChatMessage("Hola", "thread-1");
    expect(apiFetchMock).toHaveBeenCalledWith("/api/v1/chat", {
      method: "POST",
      body: {
        message: "Hola",
        threadId: "thread-1",
        supportsVita: true,
      },
    });
    expect(result.reply).toBe("Hola, soy Antares AI.");
    expect(result.executionId).toBe("exec-1");
  });

  it("declara supportsVita=true en el body para activar el agente Vita", async () => {
    apiFetchMock.mockResolvedValue({
      reply: "Hola",
      threadId: "thread-1",
      executionId: "exec-1",
      agent: "vita",
    });

    await sendChatMessage("Hola", "thread-1");
    await sendChatMessage("Hello", "thread-1", "en");

    const firstBody = apiFetchMock.mock.calls[0]?.[1]?.body as Record<
      string,
      unknown
    >;
    const secondBody = apiFetchMock.mock.calls[1]?.[1]?.body as Record<
      string,
      unknown
    >;
    expect(firstBody.supportsVita).toBe(true);
    expect(secondBody.supportsVita).toBe(true);
    expect(secondBody.language).toBe("en");
  });

  it("rechaza mensaje vacío sin llamar a la red", async () => {
    await expect(sendChatMessage("   ", "thread-1")).rejects.toThrow(
      "El mensaje no puede estar vacío.",
    );
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("envía attachmentIds junto con supportsVita y conserva la legibilidad por adjunto", async () => {
    const attachments = [{ attachmentId: "file-1", kind: "pdf", readable: false }];
    apiFetchMock.mockResolvedValue({ reply: "I could not read this file.", threadId: "thread-1", attachments });
    const signal = new AbortController().signal;
    const result = await sendChatMessage("Read this", "thread-1", "en", ["file-1"], signal);
    expect(apiFetchMock).toHaveBeenCalledWith("/api/v1/chat", expect.objectContaining({
      method: "POST", signal,
      body: { message: "Read this", threadId: "thread-1", language: "en", supportsVita: true, attachmentIds: ["file-1"] },
    }));
    expect(result.attachments).toEqual(attachments);
  });

  it("502 indisponibilidad del AI Service → mensaje amigable", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Bad Gateway", status: 502 }),
    );
    await expect(sendChatMessage("Hola", "thread-1")).rejects.toThrow(
      CHAT_UNAVAILABLE_MESSAGE,
    );
  });

  it("503 mantenimiento → mensaje amigable", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Service Unavailable", status: 503 }),
    );
    await expect(sendChatMessage("Hola", "thread-1")).rejects.toThrow(
      CHAT_UNAVAILABLE_MESSAGE,
    );
  });

  it("401 sesión inválida se propaga sin enmascarar", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Unauthorized", status: 401 }),
    );
    await expect(sendChatMessage("Hola", "thread-1")).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe("sendChatFeedback — POST /api/v1/chat/feedback", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("envía executionId + threadId + rating y devuelve ok", async () => {
    apiFetchMock.mockResolvedValue({ ok: true });
    const result = await sendChatFeedback({
      executionId: "exec-1",
      threadId: "thread-1",
      rating: 5,
    });
    expect(apiFetchMock).toHaveBeenCalledWith("/api/v1/chat/feedback", {
      method: "POST",
      body: { executionId: "exec-1", threadId: "thread-1", rating: 5 },
    });
    expect(result.ok).toBe(true);
  });

  it("incluye el comentario opcional cuando se informa", async () => {
    apiFetchMock.mockResolvedValue({ ok: true });
    await sendChatFeedback({
      executionId: "exec-1",
      threadId: "thread-1",
      rating: 4,
      comment: "Muy clara la explicación.",
    });
    expect(apiFetchMock).toHaveBeenCalledWith("/api/v1/chat/feedback", {
      method: "POST",
      body: {
        executionId: "exec-1",
        threadId: "thread-1",
        rating: 4,
        comment: "Muy clara la explicación.",
      },
    });
  });

  it("rechaza rating fuera de 1-5 sin llamar a la red", async () => {
    await expect(
      sendChatFeedback({
        executionId: "exec-1",
        threadId: "thread-1",
        rating: 0,
      }),
    ).rejects.toThrow("La calificación debe ser un entero entre 1 y 5.");
    await expect(
      sendChatFeedback({
        executionId: "exec-1",
        threadId: "thread-1",
        rating: 6,
      }),
    ).rejects.toThrow("La calificación debe ser un entero entre 1 y 5.");
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("502 → mensaje amigable", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Bad Gateway", status: 502 }),
    );
    await expect(
      sendChatFeedback({
        executionId: "exec-1",
        threadId: "thread-1",
        rating: 5,
      }),
    ).rejects.toThrow(CHAT_UNAVAILABLE_MESSAGE);
  });

  it("401 sesión inválida se propaga", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Unauthorized", status: 401 }),
    );
    await expect(
      sendChatFeedback({
        executionId: "exec-1",
        threadId: "thread-1",
        rating: 1,
      }),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe("reportChatReply — POST /api/v1/chat/reports", () => {
  const lastBody = () => apiFetchMock.mock.calls.at(-1)![1].body;
  beforeEach(() => { apiFetchMock.mockReset().mockResolvedValue({ id: "report-1" }); });

  it("envía exactamente los campos del contrato", async () => {
    await expect(reportChatReply({
      executionId: "exec-1", reason: "unsafe", comment: "  No es seguro \n", replyText: "Respuesta", source: "text",
    })).resolves.toEqual({ id: "report-1" });
    expect(apiFetchMock.mock.calls).toEqual([["/api/v1/chat/reports", {
      method: "POST",
      body: { executionId: "exec-1", reason: "unsafe", comment: "No es seguro", replyText: "Respuesta", source: "text" },
    }]]);
  });

  it("sin ejecución ni comentario envía null", async () => {
    await reportChatReply({ reason: "other", comment: "   ", replyText: "Respuesta", source: "voice" });
    expect(lastBody()).toEqual({ executionId: null, reason: "other", comment: null, replyText: "Respuesta", source: "voice" });
    await reportChatReply({ executionId: "x".repeat(129), reason: "other", replyText: "Respuesta", source: "text" });
    expect(lastBody()).toMatchObject({ executionId: null, comment: null });
  });

  it("recorta respuesta y comentario sin partir un emoji", async () => {
    await reportChatReply({ reason: "other", comment: "c".repeat(1200), replyText: "a".repeat(5000), source: "text" });
    expect(lastBody().replyText).toBe("a".repeat(4000));
    expect(lastBody().comment).toBe("c".repeat(1000));
    await reportChatReply({ reason: "other", replyText: "a".repeat(3999) + "😀", source: "text" });
    expect(lastBody().replyText).toBe("a".repeat(3999));
  });

  it("propaga el error intacto y no envía una respuesta vacía", async () => {
    apiFetchMock.mockRejectedValue(new ApiError({ message: "Too many", status: 429 }));
    await expect(reportChatReply({ reason: "other", replyText: "Respuesta", source: "text" })).rejects.toMatchObject({ status: 429 });
    apiFetchMock.mockClear();
    await expect(reportChatReply({ reason: "other", replyText: "  ", source: "text" })).rejects.toThrow();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchThreadHistory — GET /api/v1/threads/{id}/messages", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("pide la página más reciente sin params y devuelve el estado", async () => {
    apiFetchMock.mockResolvedValue({
      threadId: "thread-1",
      messageCount: 2,
      lastMessage: "¿Te sentís mejor?",
      messages: [
        { role: "user", text: "Hola" },
        { role: "bot", text: "¿Te sentís mejor?" },
      ],
    });
    const state = await fetchThreadHistory("thread-1");
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/api/v1/threads/thread-1/messages",
      { method: "GET" },
    );
    expect(state.messageCount).toBe(2);
    expect(state.messages).toHaveLength(2);
  });

  it("propaga limit + before como query de paginación", async () => {
    apiFetchMock.mockResolvedValue({
      threadId: "thread-1",
      messageCount: 30,
      lastMessage: null,
      hasMore: true,
      nextCursor: 10,
      messages: [{ role: "bot", text: "Antiguo" }],
    });
    const state = await fetchThreadHistory("thread-1", 10, 20);
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/api/v1/threads/thread-1/messages?limit=10&before=20",
      { method: "GET" },
    );
    expect(state.hasMore).toBe(true);
    expect(state.nextCursor).toBe(10);
  });

  it("503 → mensaje amigable", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Service Unavailable", status: 503 }),
    );
    await expect(fetchThreadHistory("thread-1")).rejects.toThrow(
      CHAT_UNAVAILABLE_MESSAGE,
    );
  });

  it("401 sesión inválida se propaga", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ message: "Unauthorized", status: 401 }),
    );
    await expect(fetchThreadHistory("thread-1")).rejects.toMatchObject({
      status: 401,
    });
  });
});
