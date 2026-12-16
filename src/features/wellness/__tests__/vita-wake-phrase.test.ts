import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// AWA-250: la frase se detecta en Swift; aquí se prueba el mismo patrón.
const swift = readFileSync("ios/App/App/VitaWakePlugin.swift", "utf8");
const pattern = new RegExp(/words\.range\(of: #"(.+?)"#, options/.exec(swift)![1]);

describe("frase «hey Vita»", () => {
  it.each(["hey vita", "ey, vita", "hey vida", "ey bita", "hei víta", "bueno hey vita qué tal", "hey! vitta"])(
    "despierta con «%s»", (heard) => expect(pattern.test(heard)).toBe(true));

  it.each(["vita", "hey", "la vida es bella", "hey vitamina", "rey vita", "hey bonita", "hey veta"])(
    "no despierta con «%s»", (heard) => expect(pattern.test(heard)).toBe(false));
});
