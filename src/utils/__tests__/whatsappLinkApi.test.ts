import { describe, it, expect } from "vitest";
import { whatsAppChatUrl } from "../whatsappLinkApi";

describe("whatsAppChatUrl", () => {
  it("arma el enlace wa.me con solo dígitos y el texto codificado", () => {
    expect(whatsAppChatUrl("AW-7KQM-3XPD", "+1 (865) 420-7919")).toBe("https://wa.me/18654207919?text=AW-7KQM-3XPD");
    expect(whatsAppChatUrl("hola vita", "18654207919")).toBe("https://wa.me/18654207919?text=hola%20vita");
    expect(whatsAppChatUrl(undefined, "18654207919")).toBe("https://wa.me/18654207919");
  });

  it("sin número configurado no ofrece enlace", () => {
    expect(whatsAppChatUrl("AW-7KQM-3XPD", "")).toBeNull();
    expect(whatsAppChatUrl("AW-7KQM-3XPD", "   ")).toBeNull();
  });
});
