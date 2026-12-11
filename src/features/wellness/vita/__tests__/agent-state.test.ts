import { describe, expect, it } from "vitest";
import { ApiError } from "../../../../utils/apiClient";
import { showTimeAt, vitaAgentState } from "../agent-state";
import { vitaFailureKind } from "../useVitaConversation";

describe("estado visible de Vita", () => {
  const base = { voiceOpen: false, pending: false, thinking: false, failure: null } as const;

  it("prioriza la voz, luego el turno en curso y después el último fallo", () => {
    expect(vitaAgentState({ ...base, voiceOpen: true, pending: true })).toBe("voice");
    expect(vitaAgentState({ ...base, pending: true, thinking: true })).toBe("thinking");
    expect(vitaAgentState({ ...base, pending: true })).toBe("writing");
    expect(vitaAgentState({ ...base, failure: "offline" })).toBe("offline");
    expect(vitaAgentState({ ...base, failure: "service" })).toBe("error");
    expect(vitaAgentState({ ...base, failure: "consent" })).toBe("ready");
    expect(vitaAgentState(base)).toBe("ready");
  });

  it("clasifica el fallo sin red, de servicio y de consentimiento", () => {
    expect(vitaFailureKind(new ApiError({ message: "x", errorType: "network" }))).toBe("offline");
    expect(vitaFailureKind(new ApiError({ message: "x", status: 503 }), true)).toBe("service");
    expect(vitaFailureKind(new ApiError({ message: "x", status: 503 }), false)).toBe("offline");
    expect(vitaFailureKind(new Error("x"), true)).toBe("service");
  });

  it("pinta una sola hora por grupo de mensajes seguidos del mismo autor", () => {
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 10, 10, minute)).toISOString();
    const log = [
      { role: "user" as const, at: at(0) },
      { role: "user" as const, at: at(1) },
      { role: "bot" as const, at: at(1) },
      { role: "bot" as const, at: at(9) },
    ];
    expect(log.map((_, index) => showTimeAt(log, index))).toEqual([false, true, true, true]);
  });
});
