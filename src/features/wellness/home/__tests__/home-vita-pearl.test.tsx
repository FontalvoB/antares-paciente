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

describe("HomeVitaCloud: Perla Viva", () => {
  beforeEach(() => {
    state.app = { voiceOpen: false, voiceMinimized: false };
    state.order = [];
    state.props = [];
    state.handle.greet.mockImplementation(() => state.order.push("greet"));
  });
  afterEach(cleanup);

  const mount = (onOpen = vi.fn(() => state.order.push("open"))) => {
    const view = render(<HomeVitaCloud suggestion={null} loading={false} expanded={false} onOpen={onOpen} />);
    return { ...view, onOpen, button: view.getByLabelText("Abrir Vita") };
  };

  it("reposa sin rostro y conserva la imagen como respaldo", () => {
    const { container } = mount();
    expect(state.props.at(-1)).toMatchObject({ expression: "rest", variant: "home", paused: false });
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
});
