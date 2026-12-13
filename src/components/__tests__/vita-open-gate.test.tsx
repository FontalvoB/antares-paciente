import { render } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openVita, type VitaVoiceRequest } from "../../features/wellness/vita/open-vita";

const openVoice = vi.fn();
const app = vi.hoisted(() => ({ screen: "wellness-diet" }));
vi.mock("../../context/AppContext", () => ({ useApp: () => ({ openVoice, screen: app.screen }) }));

import { VitaOpenGate, VitaOpenReady } from "../vita-open-gate";

const request: VitaVoiceRequest = {
  mode: "voice",
  autoStart: true,
  context: { source: "diet", screen: "wellness-diet" },
};

/** Sustituto del receptor de VoiceOverlay: acepta o rechaza en su layout effect. */
function FakeOverlay({ seen, accept = true }: { seen: VitaVoiceRequest[]; accept?: boolean }) {
  useLayoutEffect(() => {
    const listener = (event: Event) => {
      seen.push((event as CustomEvent<VitaVoiceRequest>).detail);
      if (accept) event.preventDefault();
    };
    window.addEventListener("vita:open", listener);
    return () => window.removeEventListener("vita:open", listener);
  }, [seen, accept]);
  return null;
}

afterEach(() => {
  openVoice.mockReset();
  app.screen = "wellness-diet";
});

describe("puerta de vita:open mientras carga la capa de voz", () => {
  it("acepta el primer toque, lo guarda y lo entrega una sola vez cuando el receptor escucha", () => {
    const seen: VitaVoiceRequest[] = [];
    const view = render(<VitaOpenGate />);
    // Dos toques mientras el chunk de VoiceOverlay sigue cargando.
    expect(openVita(request)).toBe(true);
    expect(openVita({ ...request, context: { source: "home", screen: "home" } })).toBe(true);
    expect(seen).toHaveLength(0);

    view.rerender(
      <>
        <VitaOpenGate />
        <FakeOverlay seen={seen} />
        <VitaOpenReady />
      </>,
    );
    expect(seen).toEqual([request]);
    expect(openVoice).not.toHaveBeenCalled();

    // Ya cargada, la puerta no intercepta: el receptor real decide.
    expect(openVita(request)).toBe(true);
    expect(seen).toHaveLength(2);
    view.unmount();
  });

  it("si el receptor rechaza la solicitud guardada, abre la voz como el shell", () => {
    const seen: VitaVoiceRequest[] = [];
    const view = render(<VitaOpenGate />);
    expect(openVita(request)).toBe(true);
    view.rerender(
      <>
        <VitaOpenGate />
        <FakeOverlay seen={seen} accept={false} />
        <VitaOpenReady />
      </>,
    );
    expect(seen).toEqual([request]);
    expect(openVoice).toHaveBeenCalledOnce();
    view.unmount();
  });

  it("descarta el gesto si la persona cambió de pantalla mientras cargaba la voz", () => {
    const seen: VitaVoiceRequest[] = [];
    const view = render(<VitaOpenGate />);
    expect(openVita(request)).toBe(true);
    app.screen = "prof";
    view.rerender(
      <>
        <VitaOpenGate />
        <FakeOverlay seen={seen} />
        <VitaOpenReady />
      </>,
    );
    expect(seen).toHaveLength(0);
    expect(openVoice).not.toHaveBeenCalled();
    view.unmount();
  });

  it("no reactiva el gesto tras ir a otra pantalla y volver; un toque nuevo trae su contexto", () => {
    const seen: VitaVoiceRequest[] = [];
    const view = render(<VitaOpenGate />);
    expect(openVita(request)).toBe(true);
    app.screen = "prof";
    view.rerender(<VitaOpenGate />);
    app.screen = "wellness-diet";
    view.rerender(<VitaOpenGate />);
    view.rerender(
      <>
        <VitaOpenGate />
        <FakeOverlay seen={seen} />
        <VitaOpenReady />
      </>,
    );
    expect(seen).toHaveLength(0);
    expect(openVoice).not.toHaveBeenCalled();
    view.unmount();

    const seen2: VitaVoiceRequest[] = [];
    const again = render(<VitaOpenGate />);
    expect(openVita(request)).toBe(true);
    app.screen = "prof";
    again.rerender(<VitaOpenGate />);
    const profile: VitaVoiceRequest = { ...request, context: { source: "profile", screen: "prof" } };
    expect(openVita(profile)).toBe(true);
    again.rerender(
      <>
        <VitaOpenGate />
        <FakeOverlay seen={seen2} />
        <VitaOpenReady />
      </>,
    );
    expect(seen2).toEqual([profile]);
    again.unmount();
  });

  it("avisa con onHold para montar la capa de voz en cuanto llega el gesto", () => {
    const onHold = vi.fn();
    const view = render(<VitaOpenGate onHold={onHold} />);
    expect(onHold).not.toHaveBeenCalled();
    expect(openVita(request)).toBe(true);
    expect(onHold).toHaveBeenCalledOnce();
    view.unmount();
  });

  it("sin la puerta montada no acepta nada, para que el shell use su salida", () => {
    expect(openVita(request)).toBe(false);
  });
});
