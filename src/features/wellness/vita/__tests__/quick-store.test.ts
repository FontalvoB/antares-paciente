import { expect, it, vi } from "vitest";
import { onQuickVoice, requestQuickVoice } from "../quick-store";
import { mentionedItems } from "../mentioned-items";

it("solo abre el dictado en el panel activo", () => {
  const previous = vi.fn();
  const current = vi.fn();
  const leave = onQuickVoice(previous);
  const dispose = onQuickVoice(current);
  leave();
  expect(requestQuickVoice()).toBe(true);
  expect(current).toHaveBeenCalledOnce();
  expect(previous).not.toHaveBeenCalled();
  dispose();
  expect(requestQuickVoice()).toBe(false);
});

it("usa imágenes locales una sola vez por alimento nombrado", () => {
  expect(mentionedItems("Aguacate, avocado")).toHaveLength(1);
  expect(mentionedItems("No tengo datos")).toEqual([]);
});
