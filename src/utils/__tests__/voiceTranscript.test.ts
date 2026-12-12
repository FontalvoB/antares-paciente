import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../../types";
import { collapseVoiceTranscript } from "../voiceTranscript";

let seq = 0;
const msg = (role: ChatMessage["role"], text: string): ChatMessage =>
  ({ id: `m${++seq}`, role, text, time: "", channel: "voice" });

describe("collapseVoiceTranscript (AWA-202)", () => {
  it("deja una sola burbuja para los estados parciales del saludo", () => {
    const out = collapseVoiceTranscript([
      msg("bot", "Hola, soy…"),
      msg("bot", "Hola, soy Vita. ¿En qué…"),
      msg("bot", "Hola, soy Vita. ¿En qué te ayudo hoy?"),
    ]);
    expect(out.map((m) => m.text)).toEqual(["Hola, soy Vita. ¿En qué te ayudo hoy?"]);
  });

  it("descarta marcadores «…» de bot y de usuario", () => {
    const out = collapseVoiceTranscript([msg("bot", "…"), msg("bot", "..."), msg("user", " … "), msg("user", "Hola")]);
    expect(out.map((m) => m.text)).toEqual(["Hola"]);
  });

  it("cinco turnos producen exactamente cinco más cinco burbujas", () => {
    const turns = Array.from({ length: 5 }, (_, i) => [
      msg("user", `Pregunta ${i}`),
      msg("bot", "Pensando…"),
      msg("bot", `Pensando… respuesta ${i}`),
      msg("bot", `Pensando… respuesta ${i}`),
    ]).flat();
    const out = collapseVoiceTranscript(turns);
    expect(out.filter((m) => m.role === "user")).toHaveLength(5);
    expect(out.filter((m) => m.role === "bot")).toHaveLength(5);
  });

  it("ignora un estado más corto que llega tarde y conserva turnos distintos", () => {
    const out = collapseVoiceTranscript([
      msg("bot", "Respuesta completa."),
      msg("bot", "Respuesta"),
      msg("user", "Gracias"),
      msg("bot", "De nada"),
    ]);
    expect(out.map((m) => m.text)).toEqual(["Respuesta completa.", "Gracias", "De nada"]);
  });
});

describe("U11 · historial de la llamada", () => {
  it("conserva la pregunta entre el saludo inicial y sus ecos parcial y en inglés", () => {
    const first = msg("bot", "Hola, soy Vita. ¿En qué te puedo ayudar hoy?");
    const question = msg("user", "Hola, Vita. ¿Por dónde empiezo?");
    const reply = msg("bot", "Hola, soy Vita. Empecemos por tu plan.");
    expect(collapseVoiceTranscript([
      first, question, msg("bot", "Hola, soy Vita. ¿En qué..."),
      msg("bot", "Hey, I'm Vita. What can I help you with today?"), reply,
    ])).toEqual([first, question, reply]);
  });

  it("no publica un fragmento huérfano ni descarta palabras del paciente", () => {
    const user = msg("user", "Hola, soy Vita. ¿En qué…");
    expect(collapseVoiceTranscript([user, msg("bot", user.text)])).toEqual([user]);
  });

  it("separa respuestas con identificadores distintos aunque coincida el inicio", () => {
    const turns = ["Sí", "Sí, ya está."].map((text, i) => ({ ...msg("bot", text), providerResponseId: String(i) }));
    expect(collapseVoiceTranscript(turns)).toEqual(turns);
  });
});

it.each([["es", "en"], ["es", "es"], ["en", "es"], ["en", "en"]] as const)(
  "historial %s, saludo inicial %s y pregunta entre saludos", (lang, first) => {
    const hello = { es: msg("bot", "Hola, soy Vita."), en: msg("bot", "Hey, I'm Vita. What can I help you with today?") };
    const question = msg("user", "¿Mi plan?");
    const reply = msg("bot", "Hola, soy Vita. Empecemos por hoy.");
    expect(collapseVoiceTranscript([hello[first], question, hello[first === "es" ? "en" : "es"], reply], lang))
      .toEqual([hello[lang], question, reply]);
  },
);

it("resume avisos de silencio consecutivos y respeta preguntas y respuestas útiles", () => {
  const waiting = msg("bot", "Estoy aquí cuando tengas una pregunta.");
  const question = msg("user", "¿Mi sesión?");
  const answer = msg("bot", "Estoy aquí cuando tengas una pregunta. Tu sesión dura 17 minutos.");
  expect(collapseVoiceTranscript([waiting, msg("bot", "Seguiré aquí esperando tu pregunta."),
    msg("bot", "Estoy aquí cuando quieras escribir algo."), question, answer]))
    .toEqual([waiting, question, answer]);
});

it.each([["es", "Hola, soy Vita."], ["en", "Hey, I'm Vita. What can I help you with today?"]] as const)(
  "un saludo tardío en %s no sustituye una respuesta útil sin identificador", (lang, greeting) => {
    const reply = msg("bot", greeting + " Empecemos por tu plan.");
    const question = msg("user", "¿Mi plan?");
    expect(collapseVoiceTranscript([msg("bot", greeting), reply, question, msg("bot", greeting)], lang))
      .toEqual([reply, question]);
  },
);
