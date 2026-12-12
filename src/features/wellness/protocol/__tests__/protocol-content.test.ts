import { describe, expect, it } from "vitest";
import en from "../../../../i18n/en.json";
import es from "../../../../i18n/es.json";
import { PROTOCOL_STEPS } from "../../state/wellness-home-store";
import { PROTOCOL_STEP_CONTENT } from "../protocol-content";

const texts = Object.values(PROTOCOL_STEP_CONTENT).flatMap(({ why, tip }) => [why, tip]);

describe("contenido del protocolo", () => {
  it("cubre los cinco pasos", () => {
    for (const step of PROTOCOL_STEPS) {
      expect(PROTOCOL_STEP_CONTENT[step.id].why.length).toBeGreaterThan(0);
      expect(PROTOCOL_STEP_CONTENT[step.id].tip.length).toBeGreaterThan(0);
    }
  });

  it("tiene traducción en es y en", () => {
    for (const text of [...texts, "Por qué importa"]) {
      expect(es).toHaveProperty([text]);
      expect(en).toHaveProperty([text]);
      expect((en as Record<string, string>)[text]).not.toBe(text);
    }
  });

  it("no usa lenguaje clínico ni promesas de resultados", () => {
    const banned = /diagn|tratamiento|dosis|cura|garantiz|sanar|enfermedad/i;
    for (const text of texts) expect(text).not.toMatch(banned);
  });
});
