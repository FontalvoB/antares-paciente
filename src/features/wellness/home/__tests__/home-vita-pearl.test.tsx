import { cleanup, fireEvent, render } from "@testing-library/react";
import { useImperativeHandle } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// AWA-216: la Perla de Inicio acompaña la entrada a Vita sin retrasarla ni cambiarla.
const state = vi.hoisted(() => ({
  app: { voiceOpen: false, voiceMinimized: false },
  order: [] as string[],
  props: [] as Record<string, unknown>[],
  handle: { greet: vi.fn(), press: vi.fn(), release: vi.fn() },
}));

vi.mock("../../../../context/AppContext", () => ({ useApp: () => state.app }));
vi.mock("../../../../services/haptics", () => ({ light: vi.fn() }));
vi.mock("../../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string) => key, lang: "es" }) }));
vi.mock("../../../../components/brand/vita-pearl/VitaPearl", () => ({
  VitaPearl: (props: Record<string, unknown> & { ref?: unknown; fallback: React.ReactNode }) => {
    state.props.push(props);
    useImperativeHandle(props.ref as never, () => state.handle, []);
    return <span data-testid="pearl">{props.fallback}</span>;
  },
}));

import { HomeVitaCloud } from "../HomeVitaCloud";
import { readVitaCallLevel, setVitaCallPresence } from "../../vita/call-presence";
import { act } from "@testing-library/react";

describe("HomeVitaCloud: Perla Viva", () => {
  beforeEach(() => {
    state.app = { voiceOpen: false, voiceMinimized: false };
    state.order = [];
    state.props = [];
    state.handle.greet.mockImplementation(() => state.order.push("greet"));
  });
  afterEach(() => {
    cleanup();
    setVitaCallPresence(null);
  });

  const mount = (onOpen = vi.fn(() => state.order.push("open"))) => {
    const view = render(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={onOpen} />);
    return { ...view, onOpen, button: view.getByLabelText("Abrir Vita") };
  };

  it("reposa sin rostro y conserva la imagen como respaldo", () => {
    const { container } = mount();
    expect(state.props.at(-1)).toMatchObject({ expression: "rest", variant: "home", paused: false, ambient: true });
    expect(state.props.at(-1)?.readInputLevel).toBeUndefined();
    expect(state.props.at(-1)?.readOutputLevel).toBeUndefined();
    expect(container.querySelector("img.hm2-pearl")).not.toBeNull();
  });

  it("abre Vita primero y luego saluda, una vez por toque", () => {
    const { button, onOpen } = mount();
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(state.order).toEqual(["open", "greet"]);
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("presionar aplasta; soltar rebota; un scroll cancela sin rebote", () => {
    const { button } = mount();
    fireEvent.pointerDown(button, { button: 0 });
    expect(state.handle.press).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(button);
    expect(state.handle.release).toHaveBeenLastCalledWith(true);
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.pointerCancel(button);
    expect(state.handle.release).toHaveBeenLastCalledWith(false);
    fireEvent.pointerDown(button, { button: 2 });
    expect(state.handle.press).toHaveBeenCalledTimes(2);
  });

  it("el teclado aplasta y suelta sin cancelar la acción del botón", () => {
    const { button } = mount();
    const down = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(false);
    expect(state.handle.press).toHaveBeenCalled();
    fireEvent.keyUp(button, { key: "Enter" });
    expect(state.handle.release).toHaveBeenLastCalledWith(true);
  });

  it("duerme mientras la llamada a pantalla completa tapa Inicio", () => {
    state.app = { voiceOpen: true, voiceMinimized: false };
    mount();
    expect(state.props.at(-1)).toMatchObject({ paused: true });
    cleanup();
    state.app = { voiceOpen: true, voiceMinimized: true };
    mount();
    expect(state.props.at(-1)).toMatchObject({ paused: false });
  });

  it("la nube de llamada activa restaura la llamada y saluda", () => {
    const onOpen = vi.fn(() => state.order.push("open"));
    const view = render(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={onOpen} activeCallLabel="Vita te escucha" />);
    fireEvent.click(view.getByText("Restaurar llamada"));
    expect(state.order).toEqual(["open", "greet"]);
  });

  describe("llamada minimizada", () => {
    const last = () => state.props.at(-1)!;
    const publish = (phase: "connecting" | "listening" | "thinking" | "speaking" | "muted", muted = false) =>
      act(() => setVitaCallPresence({ phase, muted }));

    it("sigue la fase real y solo lee el nivel del turno que corresponde", () => {
      state.app = { voiceOpen: true, voiceMinimized: true };
      mount();
      expect(last()).toMatchObject({ expression: "rest", paused: false });
      publish("connecting");
      expect(last()).toMatchObject({ expression: "connecting" });
      expect(last().readInputLevel).toBeUndefined();
      expect(last().readOutputLevel).toBeUndefined();
      publish("listening");
      expect(last()).toMatchObject({ expression: "listening" });
      expect(last().readInputLevel).toBe(readVitaCallLevel);
      expect(last().readOutputLevel).toBeUndefined();
      publish("thinking");
      expect(last()).toMatchObject({ expression: "thinking" });
      expect(last().readInputLevel).toBeUndefined();
      expect(last().readOutputLevel).toBeUndefined();
      publish("speaking");
      expect(last()).toMatchObject({ expression: "speaking" });
      expect(last().readOutputLevel).toBe(readVitaCallLevel);
      expect(last().readInputLevel).toBeUndefined();
    });

    it("silenciado: rostro quieto sin leer; si Vita habla, su boca sigue su voz", () => {
      state.app = { voiceOpen: true, voiceMinimized: true };
      mount();
      publish("muted", true);
      expect(last()).toMatchObject({ expression: "muted" });
      expect(last().readInputLevel).toBeUndefined();
      expect(last().readOutputLevel).toBeUndefined();
      publish("listening", true);
      expect(last()).toMatchObject({ expression: "muted" });
      expect(last().readInputLevel).toBeUndefined();
      publish("speaking", true);
      expect(last()).toMatchObject({ expression: "speaking" });
      expect(last().readOutputLevel).toBe(readVitaCallLevel);
      expect(last().readInputLevel).toBeUndefined();
    });

    it("al restaurar duerme en reposo y al colgar vuelve a reposar", () => {
      state.app = { voiceOpen: true, voiceMinimized: true };
      const view = mount();
      publish("speaking");
      expect(last()).toMatchObject({ expression: "speaking" });
      // Restaurada a pantalla completa: aunque quede un snapshot, Inicio no lo usa.
      state.app = { voiceOpen: true, voiceMinimized: false };
      view.rerender(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={view.onOpen} />);
      expect(last()).toMatchObject({ expression: "rest", paused: true });
      expect(last().readOutputLevel).toBeUndefined();
      state.app = { voiceOpen: true, voiceMinimized: true };
      view.rerender(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={view.onOpen} />);
      expect(last()).toMatchObject({ expression: "speaking", paused: false });
      // Colgada.
      state.app = { voiceOpen: false, voiceMinimized: false };
      act(() => setVitaCallPresence(null));
      view.rerender(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={view.onOpen} />);
      expect(last()).toMatchObject({ expression: "rest", paused: false });
      expect(last().readInputLevel).toBeUndefined();
      expect(last().readOutputLevel).toBeUndefined();
    });

    it("un snapshot sin llamada abierta no pone rostro", () => {
      publish("listening");
      mount();
      expect(last()).toMatchObject({ expression: "rest" });
    });
  });
});
