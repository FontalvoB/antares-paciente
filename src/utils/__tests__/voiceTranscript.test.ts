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
