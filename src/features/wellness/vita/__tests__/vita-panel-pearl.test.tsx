import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// AWA-216: el panel de Vita usa la misma Perla Viva de Inicio y voz, siguiendo
// el estado real del chat; sin lienzo pinta la Perla estática, no el orbe con rostro.
const state = vi.hoisted(() => ({
  panelRenders: 0,
  props: [] as Record<string, unknown>[],
  reducedMotion: false,
  chat: [] as Record<string, unknown>[],
}));

vi.mock("../../../../components/brand/vita-pearl/VitaPearl", () => ({
  VitaPearl: (props: { expression: string; tone?: string; variant: string; fallback: ReactNode }) => {
    state.props.push(props);
    return (
      <span data-testid="pearl" data-expression={props.expression} data-tone={props.tone} data-variant={props.variant}
        aria-hidden="true">
        {props.fallback}
      </span>
    );
  },
}));
vi.mock("../../../../components/brand/PerlaOrb", () => ({
  PerlaOrb: () => <span data-testid="legacy-perla" />,
}));
vi.mock("../../../../hooks/useMotionPrefs", () => ({
  useMotionPrefs: () => {
    state.panelRenders++;
    return { reducedMotion: state.reducedMotion, transition: () => ({}) };
  },
}));
vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({
    user: null,
    threadId: "thread",
    chat: state.chat,
    captureHistoryHydrator: () => vi.fn(),
    captureChatGuard: () => () => true,
    navigate: vi.fn(),
    openVoice: vi.fn(),
    openTests: vi.fn(),
    showToast: vi.fn(),
  }),
}));
vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" as const }) };
});
vi.mock("../../../../utils/threadApi", () => ({ fetchThreadState: vi.fn().mockResolvedValue(null) }));
vi.mock("../../../../utils/authApi", () => ({ getAccessToken: () => null }));
vi.mock("../../../../services/chat/chat-service", () => ({
  CHAT_UNAVAILABLE_MESSAGE: "No disponible.",
  sendChatMessage: vi.fn(),
}));
vi.mock("../../../../services/chat/vita-attachments-service", () => ({
  VITA_ATTACHMENT_LIMIT: 3,
  VITA_ATTACHMENT_MAX_BYTES: 10 * 1024 * 1024,
  VITA_FILE_ACCEPT: "image/png",
  uploadVitaAttachment: vi.fn(),
  deleteVitaAttachment: vi.fn(),
}));
vi.mock("../../../../services/media/camera-service", () => ({ captureChatImage: vi.fn(), dataUrlToBlob: vi.fn() }));
vi.mock("../../../../components/chat/VitaActions", () => ({ VitaActions: () => null }));
vi.mock("../../../../components/chat/ChatFeedbackAction", () => ({ ChatFeedbackAction: () => null }));
vi.mock("framer-motion", async (original) => ({
  ...(await original<object>()),
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonButton: ({ children, onClick, disabled, "aria-label": label, className }: ComponentProps<"button">) =>
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className={className}>{children}</button>,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
  IonActionSheet: () => null,
  IonAlert: ({ isOpen, header, buttons }: { isOpen: boolean; header: string; buttons: { text: string; handler?: () => void }[] }) =>
    isOpen ? <div role="alertdialog">{header}{buttons.map((button) =>
      <button key={button.text} type="button" onClick={button.handler}>{button.text}</button>)}</div> : null,
  IonTextarea: ({ value, onIonInput, onKeyDown, "aria-label": label }: {
    value: string; "aria-label": string;
    onIonInput: (event: { detail: { value: string } }) => void;
    onKeyDown: ComponentProps<"textarea">["onKeyDown"];
  }) => <textarea aria-label={label} value={value} onKeyDown={onKeyDown}
    onChange={(event) => onIonInput({ detail: { value: event.currentTarget.value } })} />,
}));

import { sendChatMessage } from "../../../../services/chat/chat-service";
import { VitaEntry } from "../VitaEntry";

const live = { greeting: "Buenas tardes", progress: "Llevas 1 de 5 pasos.", chips: [] };
const header = () => document.querySelector<HTMLElement>(".vita-panel-avatar [data-testid=pearl]");
const welcome = () => document.querySelector<HTMLElement>(".vita-live-orb [data-testid=pearl]");

function openPanel() {
  // Como en vita-entry.test: happy-dom no completa las animaciones WAAPI de motion.
  render(<MotionConfig isStatic><VitaEntry module="home" live={live} /></MotionConfig>);
  fireEvent.click(document.querySelector<HTMLButtonElement>('[data-vita-module="home"] .vita-entry-trigger')!);
  return within(screen.getByRole("dialog"));
}

describe("VitaEntry — Perla Viva del panel", () => {
  beforeEach(() => {
    state.props = [];
    state.reducedMotion = false;
    state.chat = [];
    localStorage.clear();
  });
  afterEach(cleanup);

  it("PERF aísla ambas perlas del borrador de nueve caracteres", () => {
    const dialog = openPanel();
    const input = dialog.getByLabelText("Escribe un mensaje…") as HTMLTextAreaElement;
    expect(header()).toBeTruthy();
    expect(welcome()).toBeTruthy();
    state.props = [];
    state.panelRenders = 0;
    for (const key of "Hola Vita") fireEvent.change(input, { target: { value: input.value + key } });
    expect(input.value).toBe("Hola Vita");
    expect(state.props).toHaveLength(0);
    expect(state.panelRenders).toBe(0);
    fireEvent.click(dialog.getByLabelText("Cerrar Vita"));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-vita-module="home"] .vita-entry-trigger')!);
    expect((screen.getByLabelText("Escribe un mensaje…") as HTMLTextAreaElement).value).toBe("Hola Vita");
  });

  it("pinta la Perla nueva en la cabecera y en la bienvenida, sin el orbe con rostro", () => {
    const dialog = openPanel();
    expect(dialog.getByText("Buenas tardes")).toBeTruthy();
    expect(header()).not.toBeNull();
    expect(welcome()).not.toBeNull();
    // El orbe flotante (VitaOrb) queda fuera de alcance; el panel ya no usa el rostro anterior.
    expect(screen.getByRole("dialog").querySelector("[data-testid=legacy-perla]")).toBeNull();
    // Decorativa: los contenedores siguen ocultos a lectores de pantalla.
    expect(document.querySelector(".vita-panel-avatar")!.getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelector(".vita-live-orb")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("reposa en tono claro sobre la cabecera clara y sobre la bienvenida", () => {
    openPanel();
    expect(header()!.dataset).toMatchObject({ expression: "rest", tone: "light", variant: "home" });
    expect(welcome()!.dataset).toMatchObject({ expression: "rest", tone: "light", variant: "home" });
  });

  it("usa la Perla estática como respaldo en ambas superficies", () => {
    openPanel();
    for (const pearl of [header()!, welcome()!]) {
      const img = pearl.querySelector("img.vita-chat-pearl")!;
      expect(img).not.toBeNull();
      expect(img.getAttribute("alt")).toBe("");
    }
  });

  it("piensa mientras la respuesta está pendiente y vuelve a reposar al llegar", async () => {
    let complete!: (value: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const dialog = openPanel();
    fireEvent.change(dialog.getByLabelText("Escribe un mensaje…"), { target: { value: "Hola" } });
    fireEvent.keyDown(dialog.getByLabelText("Escribe un mensaje…"), { key: "Enter" });
    expect(dialog.getByText("Pensando…")).toBeTruthy();
    expect(header()!.dataset.expression).toBe("thinking");
    await act(async () => complete({ reply: "Listo.", threadId: "thread" }));
    expect(dialog.getByText("Listo.")).toBeTruthy();
    expect(header()!.dataset.expression).toBe("rest");
  });

  it.each([false, true])("sigue la respuesta salvo que el usuario suba a leer (subió %s)", async movedUp => {
    let complete!: (value: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    const dialog = openPanel();
    const log = dialog.getByRole("log");
    let height = 900;
    let top = 0;
    Object.defineProperties(log, {
      clientHeight: { value: 400 },
      scrollHeight: { get: () => height },
      scrollTop: { get: () => top, set: (value: number) => { top = Math.min(value, height - 400); } },
    });
    const input = dialog.getByLabelText("Escribe un mensaje…");
    fireEvent.change(input, { target: { value: "Hola" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(top).toBe(500));
    height = 1100;
    log.scrollTop = movedUp ? 200 : 496;
    fireEvent.scroll(log);
    await act(async () => complete({ reply: "Listo.", threadId: "thread" }));
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(top).toBe(movedUp ? 200 : 700);
  });

  it("respeta la preferencia de movimiento reducido", () => {
    state.reducedMotion = true;
    openPanel();
    expect(state.props.length).toBeGreaterThan(0);
    for (const props of state.props) expect(props.reducedMotion).toBe(true);
  });

  // Lane N: estados del agente, cancelación, reintento y borrado confirmado.
  it("detiene la respuesta en curso desde el botón de enviar", async () => {
    vi.mocked(sendChatMessage).mockImplementationOnce(() => new Promise(() => {}));
    const dialog = openPanel();
    fireEvent.change(dialog.getByLabelText("Escribe un mensaje…"), { target: { value: "Hola" } });
    fireEvent.keyDown(dialog.getByLabelText("Escribe un mensaje…"), { key: "Enter" });
    expect(document.querySelector(".vita-thinking")).not.toBeNull();
    fireEvent.click(dialog.getByLabelText("Detener respuesta"));
    expect(dialog.getByText("Respuesta detenida")).toBeTruthy();
    expect(document.querySelector(".vita-thinking")).toBeNull();
    expect(dialog.getByLabelText("Enviar")).toBeTruthy();
  });

  it("sin conexión marca el mensaje como no enviado y lo reintenta sin duplicarlo", async () => {
    const { ApiError } = await import("../../../../utils/apiClient");
    vi.mocked(sendChatMessage)
      .mockRejectedValueOnce(new ApiError({ message: "x", errorType: "network" }))
      .mockResolvedValueOnce({ reply: "Ya estoy.", threadId: "thread" });
    const dialog = openPanel();
    fireEvent.change(dialog.getByLabelText("Escribe un mensaje…"), { target: { value: "¿Sigues ahí?" } });
    await act(async () => { fireEvent.keyDown(dialog.getByLabelText("Escribe un mensaje…"), { key: "Enter" }); });
    expect(dialog.getByText("No se envió")).toBeTruthy();
    expect(dialog.getByRole("alert").textContent).toContain("Sin conexión");
    await act(async () => { fireEvent.click(dialog.getByText("Reintentar el último mensaje")); });
    expect(dialog.getAllByText("¿Sigues ahí?")).toHaveLength(1);
    expect(dialog.getByText("Ya estoy.")).toBeTruthy();
    expect(dialog.queryByText("No se envió")).toBeNull();
  });

  it("pide confirmación antes de borrar la conversación", async () => {
    vi.mocked(sendChatMessage).mockResolvedValueOnce({ reply: "Hola.", threadId: "thread" });
    const dialog = openPanel();
    fireEvent.change(dialog.getByLabelText("Escribe un mensaje…"), { target: { value: "Hola" } });
    await act(async () => { fireEvent.keyDown(dialog.getByLabelText("Escribe un mensaje…"), { key: "Enter" }); });
    fireEvent.click(dialog.getByLabelText("Borrar el historial de Vita en Inicio"));
    expect(dialog.getByText("Hola.")).toBeTruthy();
    expect(screen.getByRole("alertdialog").textContent).toContain("¿Borrar esta conversación?");
    fireEvent.click(within(screen.getByRole("alertdialog")).getByText("Borrar"));
    expect(dialog.queryByText("Hola.")).toBeNull();
  });

  it("agrupa la transcripción de voz bajo su propio rótulo, sin inventar horas", () => {
    state.chat = [
      { id: "v1", role: "bot", text: "Hola, soy Vita.", threadId: "thread", channel: "voice", status: "final" },
      { id: "v2", role: "user", text: "¿Por dónde empiezo?", threadId: "thread", channel: "voice", status: "final" },
    ];
    const dialog = openPanel();
    expect(dialog.getByText("Conversación por voz")).toBeTruthy();
    expect(dialog.getByText("¿Por dónde empiezo?")).toBeTruthy();
    expect(document.querySelectorAll(".vita-msg-voice .vita-msg-time")).toHaveLength(0);
  });

  it("U14 mide 64 turnos, ocho pulsaciones y una ráfaga de 32 fragmentos", async () => {
    state.chat = Array.from({ length: 64 }, (_, i) => ({
      id: "v" + i, role: i % 2 ? "user" : "bot", text: "Turno " + i,
      threadId: "thread", channel: "voice", status: "final",
    }));
    let emit!: (token: string) => void;
    let finish!: (value: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce((_m, _id, _lang, _files, _signal, options) => {
      emit = options!.onToken!;
      return new Promise(resolve => { finish = resolve; });
    });
    const spy = vi.spyOn(await import("../../../../components/ChatRichText"), "ChatRichText");
    try {
      const dialog = openPanel();
      const input = dialog.getByLabelText("Escribe un mensaje…") as HTMLTextAreaElement;
      const mounted = document.querySelectorAll(".vita-msg-voice").length;
      spy.mockClear();
      const timings: number[] = [];
      for (let i = 1; i <= 8; i++) {
        const start = performance.now();
        fireEvent.change(input, { target: { value: "a".repeat(i) } });
        timings.push(performance.now() - start);
      }
      const typing = spy.mock.calls.length;
      const start = performance.now();
      fireEvent.keyDown(input, { key: "Enter" });
      expect(document.querySelector(".vita-thinking")).toBeTruthy();
      const indicator = performance.now() - start;
      expect(input.value).toBe("");
      fireEvent.change(input, { target: { value: "Siguiente pregunta" } });
      spy.mockClear();
      for (let i = 0; i < 32; i++) act(() => emit("uno "));
      const renders = spy.mock.calls.length;
      await act(async () => finish({ reply: "Listo.", threadId: "thread" }));
      expect(input.value).toBe("Siguiente pregunta");
      console.info("VITA_BENCH", JSON.stringify({ mounted, typing, renders, indicator, timings }));
      expect(mounted).toBe(50);
      expect(typing).toBe(0);
      expect(renders).toBeLessThanOrEqual(2);
      fireEvent.click(dialog.getByText("Mensajes anteriores"));
      expect(dialog.getByText("Turno 0")).toBeTruthy();
      fireEvent.click(dialog.getByText("Mensajes siguientes"));
      expect(dialog.getByText("Listo.")).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  }, 120000);
});
