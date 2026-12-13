import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { VitaBubbleHost } from "../VitaBubbleHost";
import { vitaBubble } from "../vita-bubble";
import { onVitaPanelRequest } from "../panel-store";

vi.mock("../../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string, params?: { text: string }) => params ? key.replace("{text}", params.text) : key }) }));
const message = { id: "exercise.today", source: "exercise", text: "¿Revisamos tu sesión?", action: { prompt: "Ver mi sesión" } } as const;
const host = (blocked = false) => <VitaBubbleHost source="exercise" blocked={blocked} />;
const tick = () => act(() => { vi.advanceTimersByTime(2000); });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("acepta una sola propuesta por visita, pasa el contexto y no envía nada", () => {
  const open = vi.fn();
  const off = onVitaPanelRequest(open);
  try {
    const { container } = render(host());
    vitaBubble.say({ ...message, source: "diet" });
    vitaBubble.say({ ...message, id: "companion.exercise" });
    vitaBubble.say(message);
    vitaBubble.say(message);
    tick();
    expect(container.querySelectorAll(".vita-speech")).toHaveLength(1);
    const announcement = container.querySelectorAll('[role="status"]');
    expect(announcement).toHaveLength(1);
    expect(announcement[0].textContent).toBe("Vita: " + message.text);
    expect(container.querySelector(".vita-speech-text")?.textContent).toBe(message.text);
    fireEvent.click(container.querySelector(".vita-speech-text")!);
    expect(open).toHaveBeenCalledExactlyOnceWith(message);
    vitaBubble.say({ ...message, id: "again" });
    tick();
    expect(container.querySelector(".vita-speech")).toBeNull();
  } finally { off(); }
});

it("espera al cierre de la llamada y permite cancelar y deslizar sin abrir el panel", () => {
  const { container, rerender } = render(host(true));
  const cancel = vitaBubble.say(message);
  tick();
  expect(container.querySelector(".vita-speech")).toBeNull();
  cancel();
  rerender(host());
  tick();
  expect(container.querySelector(".vita-speech")).toBeNull();
  vitaBubble.say(message);
  tick();
  const bubble = container.querySelector(".vita-speech")!;
  fireEvent.pointerDown(bubble, { clientX: 50 });
  fireEvent.pointerUp(bubble, { clientX: 130 });
  expect(container.querySelector(".vita-speech")).toBeNull();
});

it.each(["Hoy → Historial", "cambio de agua", "inicio de sesión de ejercicio"])(
  "retira la propuesta visible sin repetir el aviso al cambiar de contexto (%s)", change => {
    const source = change.startsWith("inicio") ? "exercise" : "diet";
    const { container, rerender } = render(<VitaBubbleHost source={source} blocked={false} />);
    const previous = vitaBubble.say({ ...message, source });
    const cancel = vitaBubble.say({ ...message, source });
    tick();
    act(previous);
    expect(container.querySelector(".vita-speech")).toBeTruthy();
    if (source === "exercise") rerender(<VitaBubbleHost source={source} blocked />);
    act(cancel);
    rerender(<VitaBubbleHost source={source} blocked={false} />);
    vitaBubble.say({ ...message, source, id: "later" });
    tick();
    expect(container.querySelector(".vita-speech")).toBeNull();
  },
);

it("un aviso abierto explícitamente sustituye la sugerencia previa", () => {
  const { container } = render(host());
  vitaBubble.say(message);
  tick();
  vitaBubble.say({ ...message, id: "push.1", text: "Aviso de mi bandeja" });
  tick();
  expect(container.textContent).toContain("Aviso de mi bandeja");
  expect(container.textContent).not.toContain(message.text);
});
