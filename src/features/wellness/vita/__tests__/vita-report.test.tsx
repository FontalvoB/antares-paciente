import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import type { ComponentProps, ReactNode } from "react";
import { createContext, useContext, useEffect, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  chat: [] as Record<string, unknown>[],
  toast: vi.fn(),
}));

vi.mock("../../../../components/brand/vita-pearl/VitaPearl", () => ({ VitaPearl: () => null }));
vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({
    user: null, threadId: "thread", chat: state.chat,
    captureHistoryHydrator: () => vi.fn(), captureChatGuard: () => () => true,
    navigate: vi.fn(), openVoice: vi.fn(), openTests: vi.fn(), showToast: state.toast,
  }),
}));
vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" as const }) };
});
vi.mock("../../../../utils/threadApi", () => ({ fetchThreadState: vi.fn().mockResolvedValue(null) }));
// Cuenta sintética: con ella el historial sí se guarda en el dispositivo.
vi.mock("../../../../utils/authApi", () => ({
  getAccessToken: () => "x." + btoa(JSON.stringify({ sub: "0f8fad5b-d9cb-469f-a165-70867728950e" })) + ".x",
}));
vi.mock("../../../../services/chat/chat-service", () => ({
  CHAT_UNAVAILABLE_MESSAGE: "No disponible.",
  CHAT_REPORT_COMMENT_MAX: 1000,
  sendChatMessage: vi.fn(),
  reportChatReply: vi.fn(),
}));
vi.mock("../../../../components/chat/VitaActions", () => ({ VitaActions: () => null }));
const Radio = createContext<{ value: string | null; change: (value: string) => void }>({ value: null, change: () => {} });
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonButton: ({ children, onClick, disabled, className, "aria-label": label }: ComponentProps<"button">) =>
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className={className}>{children}</button>,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonActionSheet: () => null,
  IonAlert: () => null,
  IonModal: function Modal({ isOpen, children, onDidDismiss, className }: { isOpen: boolean; children: ReactNode; onDidDismiss?: () => void; className?: string }) {
    const wasOpen = useRef(false);
    useEffect(() => {
      const dismissed = wasOpen.current && !isOpen;
      wasOpen.current = isOpen;
      if (dismissed) onDidDismiss?.();
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog" className={className}>{children}</div> : null;
  },
  IonRadioGroup: ({ children, value, onIonChange }: { children: ReactNode; value: string | null; onIonChange: (event: { detail: { value: string } }) => void }) =>
    <Radio.Provider value={{ value, change: (next) => onIonChange({ detail: { value: next } }) }}>
      <div role="radiogroup">{children}</div>
    </Radio.Provider>,
  IonRadio: function MockRadio({ children, value, disabled }: { children: ReactNode; value: string; disabled?: boolean }) {
    const group = useContext(Radio);
    return <label><input type="radio" disabled={disabled} checked={group.value === value} onChange={() => group.change(value)} />{children}</label>;
  },
  IonTextarea: ({ value, onIonInput, label, maxlength, "aria-label": aria }: {
    value: string; label?: string; maxlength?: number; "aria-label"?: string; onIonInput: (event: { detail: { value: string } }) => void;
  }) => <textarea aria-label={aria ?? label} maxLength={maxlength} value={value}
    onChange={(event) => onIonInput({ detail: { value: event.currentTarget.value } })} />,
}));

import { reportChatReply, sendChatMessage } from "../../../../services/chat/chat-service";
import { ApiError } from "../../../../utils/apiClient";
import { VitaEntry } from "../VitaEntry";
import { VitaReportHost } from "../VitaReportHost";

const ANSWER = "Prueba un paso pequeño hoy.";
const panel = () => within(document.querySelector<HTMLElement>(".vita-panel-modal")!);
const sheet = () => within(document.querySelector<HTMLElement>(".vita-report-sheet")!);

function open() {
  render(<MotionConfig isStatic><VitaEntry module="diet" /><VitaReportHost /></MotionConfig>);
  fireEvent.click(document.querySelector('[data-vita-module="diet"] .vita-entry-trigger')!);
}
async function ask() {
  await act(async () => { fireEvent.click(panel().getByText("¿Qué puedo comer hoy según mi plan?")); });
  expect(panel().getByText(ANSWER)).toBeTruthy();
}
async function send(name = "Enviar reporte") {
  await act(async () => { fireEvent.click(sheet().getByRole("button", { name })); });
}
const openReport = () => fireEvent.click(panel().getByRole("button", { name: "Reportar respuesta" }));

beforeEach(() => {
  localStorage.clear();
  state.chat = [];
  state.toast.mockReset();
  vi.mocked(sendChatMessage).mockReset().mockResolvedValue({ reply: ANSWER, threadId: "thread", executionId: "exec-1" });
  vi.mocked(reportChatReply).mockReset().mockResolvedValue({ id: "report-1" });
});
afterEach(cleanup);

describe("Reportar una respuesta de Vita", () => {
  it("cada respuesta lleva la acción, y el mensaje del usuario no", async () => {
    open();
    expect(panel().queryByRole("button", { name: "Reportar respuesta" })).toBeNull();
    await ask();
    const button = panel().getByRole("button", { name: "Reportar respuesta" });
    expect(button.closest(".vita-msg-bot")).toBeTruthy();
    expect(document.querySelector(".vita-msg-user .vita-report-action")).toBeNull();
  });

  it("no aparece mientras Vita escribe", async () => {
    let finish!: (value: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce((_m, _t, _l, _a, _s, options) => {
      options!.onToken!("Prueba");
      return new Promise((resolve) => { finish = resolve; });
    });
    open();
    await act(async () => { fireEvent.click(panel().getByText("¿Qué puedo comer hoy según mi plan?")); });
    expect(panel().getByText("Prueba")).toBeTruthy();
    expect(panel().queryByRole("button", { name: "Reportar respuesta" })).toBeNull();
    await act(async () => { finish({ reply: ANSWER, threadId: "thread" }); });
    expect(panel().getByRole("button", { name: "Reportar respuesta" })).toBeTruthy();
  });

  it("muestra la respuesta y los cuatro motivos, y exige elegir uno", async () => {
    open();
    await ask();
    openReport();
    expect(sheet().getByText(ANSWER)).toBeTruthy();
    expect(panel().getByText(ANSWER)).toBeTruthy();
    expect(sheet().getAllByRole("radio").map((radio) => radio.parentElement!.textContent)).toEqual([
      "Ofensiva o inapropiada", "Peligrosa para mi salud o mi seguridad", "Incorrecta o engañosa", "Otro motivo",
    ]);
    expect((sheet().getByLabelText("Comentario (opcional)") as HTMLTextAreaElement).maxLength).toBe(1000);
    expect((sheet().getByRole("button", { name: "Enviar reporte" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("envía el executionId en memoria, confirma y no permite repetir, ni al reabrir el panel", async () => {
    open();
    await ask();
    openReport();
    fireEvent.click(sheet().getByLabelText("Peligrosa para mi salud o mi seguridad"));
    fireEvent.change(sheet().getByLabelText("Comentario (opcional)"), { target: { value: "No es seguro" } });
    await send();
    expect(vi.mocked(reportChatReply).mock.calls).toEqual([[{
      executionId: "exec-1", reason: "unsafe", comment: "No es seguro", replyText: ANSWER, source: "text",
    }]]);
    expect(state.toast).toHaveBeenCalledWith("Gracias. Recibimos tu reporte.");
    expect(document.querySelector(".vita-report-sheet")).toBeNull();
    expect(panel().getByText("Respuesta reportada")).toBeTruthy();
    fireEvent.click(panel().getByRole("button", { name: "Cerrar Vita" }));
    fireEvent.click(document.querySelector('[data-vita-module="diet"] .vita-entry-trigger')!);
    expect(panel().getByText("Respuesta reportada")).toBeTruthy();
    expect(panel().queryByRole("button", { name: "Reportar respuesta" })).toBeNull();
  });

  it("no guarda el executionId, y una respuesta restaurada se reporta sin él", async () => {
    open();
    await ask();
    const stored = Object.values({ ...localStorage }).join(" ");
    expect(stored).toContain(ANSWER);
    expect(stored).not.toContain("exec-1");
    cleanup();
    open();
    openReport();
    fireEvent.click(sheet().getByLabelText("Otro motivo"));
    await send();
    const [input] = vi.mocked(reportChatReply).mock.calls[0];
    expect(input.executionId ?? null).toBeNull();
    expect(input).toMatchObject({ reason: "other", replyText: ANSWER, source: "text" });
  });

  it("dos toques seguidos envían un solo reporte", async () => {
    let finish!: (value: { id: string }) => void;
    vi.mocked(reportChatReply).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    open();
    await ask();
    openReport();
    fireEvent.click(sheet().getByLabelText("Otro motivo"));
    const button = sheet().getByRole("button", { name: "Enviar reporte" });
    act(() => { button.click(); button.click(); });
    expect(sheet().getByText("Enviando…")).toBeTruthy();
    // Cerrar a mitad del envío ocultaría si llegó o no.
    fireEvent.click(sheet().getByRole("button", { name: "Cerrar" }));
    expect(document.querySelector(".vita-report-sheet")).toBeTruthy();
    await act(async () => { finish({ id: "report-1" }); });
    expect(reportChatReply).toHaveBeenCalledOnce();
  });

  it("si falla conserva lo escrito y permite reintentar", async () => {
    vi.mocked(reportChatReply).mockRejectedValueOnce(new ApiError({ message: "x", status: 503 }));
    open();
    await ask();
    openReport();
    fireEvent.click(sheet().getByLabelText("Incorrecta o engañosa"));
    fireEvent.change(sheet().getByLabelText("Comentario (opcional)"), { target: { value: "Dato errado" } });
    await send();
    expect(sheet().getByText("No pudimos enviar tu reporte. Inténtalo de nuevo.")).toBeTruthy();
    expect(panel().getByText(ANSWER)).toBeTruthy();
    expect(state.toast).not.toHaveBeenCalled();
    await send("Reintentar");
    expect(vi.mocked(reportChatReply).mock.calls[1]).toEqual(vi.mocked(reportChatReply).mock.calls[0]);
    expect(panel().getByText("Respuesta reportada")).toBeTruthy();
  });

  it("429 pide intentarlo más tarde", async () => {
    vi.mocked(reportChatReply).mockRejectedValueOnce(new ApiError({ message: "x", status: 429 }));
    open();
    await ask();
    openReport();
    fireEvent.click(sheet().getByLabelText("Otro motivo"));
    await send();
    expect(sheet().getByText("Has enviado varios reportes en poco tiempo. Inténtalo de nuevo más tarde.")).toBeTruthy();
  });

  it("los turnos de voz de Vita se reportan con canal «voice»", async () => {
    state.chat = [
      { id: "u", role: "user", text: "Pregunta hablada", threadId: "thread", channel: "voice" },
      { id: "b", role: "bot", text: "Respuesta hablada", threadId: "thread", channel: "voice" },
    ];
    open();
    openReport();
    fireEvent.click(sheet().getByLabelText("Ofensiva o inapropiada"));
    await send();
    const [input] = vi.mocked(reportChatReply).mock.calls[0];
    expect(input).toMatchObject({ reason: "offensive", replyText: "Respuesta hablada", source: "voice" });
    expect(input.executionId ?? null).toBeNull();
  });
});
