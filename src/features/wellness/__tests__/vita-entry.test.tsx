import { act, cleanup, fireEvent, render as renderView, renderHook, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { PatientFooter } from "../../../components/patient-footer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VitaEntry } from "../vita";
import { VitaBubbleHost } from "../vita/VitaBubbleHost";
import { WellnessHome } from "../home/WellnessHome";
import { AppDock } from "../../../components/shell/AppDock";

vi.mock("../home/useHomeCommunityHighlight", () => ({ useHomeCommunityHighlight: () => null }));
vi.mock("../home/useHomeCommunityEvents", () => ({ useHomeCommunityEvents: () => null }));
import { WellnessProtocol } from "../protocol/WellnessProtocol";
import { WellnessDiet } from "../nutrition/WellnessDiet";
import { WellnessCloseDay } from "../checkin/WellnessCloseDay";
import { WellnessExercise } from "../exercise/WellnessExercise";
import { localISODate, savePlanSnapshot } from "../state/wellness-home-store";
import { getProtocolRewards, type ProtocolRewards } from "../protocol/protocol-rewards-api";
import { sendChatMessage } from "../../../services/chat/chat-service";
import { VITA_DOCK_KEY } from "../vita/dock";
import { readVitaVoiceOrigin } from "../../../services/chat/vita-origin";
import { useVitaConversation } from "../vita/useVitaConversation";

// Datos personales sintéticos: ninguno debe aparecer en el payload.
const PERSONAL = {
  id: "patient-7f3c2a10-4b1e-4c55-9d2e-1a2b3c4d5e6f",
  nombre: "Ana Torres",
  email: "ana.torres@example.test",
  cedula: "1020304050",
  telefono: "+57 300 555 0101",
};

vi.mock("../../../utils/threadApi", () => ({ fetchThreadState: vi.fn().mockResolvedValue(null) }));
// Dieta consulta el plan nutricional asignado con React Query; estas pruebas
// cubren el orbe de Vita, así que la cuenta no tiene plan asignado.
vi.mock("../../../hooks/useMyNutritionPlan", () => ({
  useMyNutritionPlan: () => ({ plan: null, isLoading: false, error: null, refetch: () => Promise.resolve() }),
}));
vi.mock("../calendar/useMotorDay", async (original) => ({
  ...(await original<object>()),
  useMotorDay: () => ({
    kind: "ready",
    day: { today: 3, todayLocalDate: localISODate(new Date()), status: { state: "active" }, logStatus: "open", streak: 2, real: true },
  }),
}));
vi.mock("../protocol/protocol-rewards-api", async (original) => ({
  ...(await original<object>()),
  getProtocolRewards: vi.fn(async (account: string): Promise<ProtocolRewards> => {
    if (account !== ACCOUNT) throw new Error("Cuenta inesperada");
    const today = { localDate: localISODate(new Date()), steps: { diet: 10, exercise: 10 }, bonus: 0, closed: false };
    return {
      today, history: [today], balance: 20, legacyBalance: 0, level: 1, levelName: "Nivel 1", streak: 2, longestStreak: 2,
    };
  }),
}));
vi.mock("../../../services/program/program-service", async (original) => ({
  ...(await original<object>()),
  readProgramSnapshot: () => Promise.resolve({ todayLocalDate: localISODate(new Date()), todayTasks: [] }),
}));
const testVoiceHistory: { id: string; threadId: string; text: string; role: string; channel: string }[] = [];
const state = vi.hoisted(() => ({ openVoice: vi.fn(), navigate: vi.fn(), toast: vi.fn() }));

vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    user: { ...PERSONAL },
    threadId: "proactive-thread",
    chat: testVoiceHistory,
    captureHistoryHydrator: () => vi.fn(), captureChatGuard: () => () => true,
    navigate: state.navigate,
    openVoice: state.openVoice,
    openTests: vi.fn(),
    showToast: state.toast,
  }),
}));
vi.mock("../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" as const }) };
});
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
// happy-dom no completa ni cancela limpio las animaciones WAAPI de motion.
vi.mock("framer-motion", async (original) => ({
  ...(await original<object>()),
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
// Sesión sintética: el `sub` del JWT define el espacio opaco del historial.
const ACCOUNT = "0f8fad5b-d9cb-469f-a165-70867728950e";
vi.mock("../../../utils/authApi", () => ({
  getAccessToken: () => "x." + btoa(JSON.stringify({ sub: "0f8fad5b-d9cb-469f-a165-70867728950e" })) + ".x",
}));
vi.mock("../../../services/chat/chat-service", () => ({
  CHAT_UNAVAILABLE_MESSAGE: "El asistente no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  sendChatMessage: vi.fn(),
}));
vi.mock("../../../services/chat/vita-attachments-service", () => ({
  VITA_ATTACHMENT_LIMIT: 3,
  VITA_ATTACHMENT_MAX_BYTES: 10 * 1024 * 1024,
  VITA_FILE_ACCEPT: "image/png",
  uploadVitaAttachment: vi.fn().mockResolvedValue({
    attachmentId: "att-1", kind: "image", contentType: "image/png", sizeBytes: 68,
    pageCount: null, expiresAt: new Date(Date.now() + 600_000).toISOString(),
  }),
  deleteVitaAttachment: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../../services/media/camera-service", () => ({ captureChatImage: vi.fn(), dataUrlToBlob: vi.fn() }));
vi.mock("../../../components/chat/VitaActions", () => ({ VitaActions: () => null }));
vi.mock("../../../components/chat/ChatFeedbackAction", () => ({ ChatFeedbackAction: () => null }));
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonRefresher: () => null,
  IonButton: ({ children, onClick, disabled, "aria-label": label, className }: ComponentProps<"button">) =>
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className={className}>{children}</button>,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonModal: function Modal({ isOpen, children, onDidDismiss }: { isOpen: boolean; children: ReactNode; onDidDismiss?: () => void }) {
    const wasOpen = useRef(false);
    useEffect(() => {
      const dismissed = wasOpen.current && !isOpen;
      wasOpen.current = isOpen;
      if (dismissed) onDidDismiss?.();
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog" onKeyUp={() => onDidDismiss?.()}>{children}</div> : null;
  },
  IonActionSheet: ({ isOpen, header, buttons }: {
    isOpen: boolean; header: string; buttons: { text: string; handler?: () => void }[];
  }) => isOpen ? <div role="dialog" aria-label={header}>
    {buttons.map(({ text, handler }) => <button type="button" key={text} onClick={handler}>{text}</button>)}
  </div> : null,
  IonTextarea: ({ value, onIonInput, onKeyDown, "aria-label": label }: {
    value: string; "aria-label": string;
    onIonInput: (event: { detail: { value: string } }) => void;
    onKeyDown: ComponentProps<"textarea">["onKeyDown"];
  }) => <textarea aria-label={label} value={value} onKeyDown={onKeyDown}
    onChange={(event) => onIonInput({ detail: { value: event.currentTarget.value } })} />,
}));

const orb = (module: string) => document.querySelector(`[data-vita-module="${module}"] .vita-entry-trigger`) as HTMLButtonElement | null;
const homeOrb = () => document.querySelector<HTMLButtonElement>(".hm2-dock-vita")!;
const openChat = (node: HTMLElement) => fireEvent.keyDown(node, { key: "Enter", shiftKey: true });
const openPanelFrom = (module: string) =>
  module === "home" ? openChat(homeOrb()) : fireEvent.click(orb(module)!);

let queryClient: QueryClient;
function render(view: ReactElement) {
  return renderView(view, { wrapper: ({ children }) => (
    <QueryClientProvider client={queryClient}><MotionConfig isStatic>{children}</MotionConfig></QueryClientProvider>
  ) });
}

function sentPayload() {
  const [message, threadId, language, attachments, , options] = vi.mocked(sendChatMessage).mock.calls.at(-1)!;
  return { message, threadId, language, attachments, options, moduleContext: options?.moduleContext };
}

function expectNoPersonalData(value: unknown) {
  const serialized = JSON.stringify(value);
  for (const secret of Object.values(PERSONAL)) expect(serialized).not.toContain(secret);
  expect(serialized).not.toMatch(/patient|cedula|email|telefono|nombre/i);
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  localStorage.clear();
  vi.mocked(sendChatMessage).mockResolvedValue({ reply: "Prueba un paso pequeño hoy.", threadId: "proactive-thread", executionId: "exec-1" });
  const today = new Date();
  savePlanSnapshot({
    name: "Ana", goal: "bajar", startDate: localISODate(today), createdAt: today.toISOString(),
    totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500,
  });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
});

/** Inicio tal como lo pinta PatientLayout: la página y el dock del shell (AppDock). */
function HomeWithDock() {
  return (
    <>
      <WellnessHome />
      <AppDock current="home" />
    </>
  );
}

describe("VitaEntry — orbe en módulos", () => {
  it.each([
    ["exercise", () => <WellnessExercise />],
    ["protocol", () => <WellnessProtocol />],
    ["diet", () => <WellnessDiet />],
    ["close-day", () => <WellnessCloseDay />],
  ])("el orbe aparece en %s con aria-expanded y etiqueta descriptiva", (module, View) => {
    render(<View />);
    const trigger = orb(module);
    expect(trigger).toBeTruthy();
    expect(trigger!.getAttribute("aria-expanded")).toBe("false");
    expect(trigger!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger!.getAttribute("aria-label")).toMatch(/^Preguntar a Vita sobre /);
  });

  it("en Control de medicamentos Vita nombra el módulo como lo ve el usuario (AWA-220)", () => {
    render(<VitaEntry module="medications" />);
    expect(orb("medications")!.getAttribute("aria-label")).toBe("Preguntar a Vita sobre Control de medicamentos");
  });

  it.each([
    ["home", () => <HomeWithDock />, "adherencePct"],
    ["protocol", () => <WellnessProtocol />, "pendingSteps"],
    ["diet", () => <WellnessDiet />, "mealsTotal"],
  ])("desde %s envía el contexto del módulo sin datos personales", async (module, View, key) => {
    await act(async () => { render(<View />); });
    openPanelFrom(module);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Escribe un mensaje…"), { target: { value: "¿Qué hago ahora?" } });
    await act(async () => { fireEvent.click(within(dialog).getByLabelText("Enviar")); });
    const payload = sentPayload();
    // Sin hilo del cliente: el backend lo deriva del JWT.
    expect(payload.threadId).toBe("");
    expect(payload.options?.omitThreadId).toBe(true);
    expectNoPersonalData(vi.mocked(sendChatMessage).mock.calls.at(-1));
    expect(JSON.stringify(vi.mocked(sendChatMessage).mock.calls.at(-1))).not.toContain(ACCOUNT);
    expect(payload.moduleContext?.module).toBe(module);
    expect(payload.moduleContext?.summary).toHaveProperty(key);
    if (module === "home") {
      expect(payload.moduleContext?.summary).toMatchObject({ adherencePct: 6, protocolDone: 2, protocolTotal: 5 });
    }
    expectNoPersonalData(payload.moduleContext);
    expect(await within(dialog).findByText("Prueba un paso pequeño hoy.")).toBeTruthy();
  });
});

describe("VitaEntry — entrada en Inicio", () => {
  it("omite la adherencia cuando no se pudieron confirmar las recompensas de la cuenta", async () => {
    vi.mocked(getProtocolRewards).mockRejectedValueOnce(new Error("Sin conexión"));
    await act(async () => { render(<HomeWithDock />); });
    openChat(homeOrb());
    const panel = within(screen.getByRole("dialog"));
    await act(async () => { fireEvent.click(panel.getByText("¿Qué me conviene priorizar hoy?")); });
    const summary = sentPayload().moduleContext?.summary;
    expect(summary).toMatchObject({ day: 3 });
    expect(summary).not.toHaveProperty("adherencePct");
    expect(summary).not.toHaveProperty("protocolDone");
  });

  it("el orbe flotante abre el panel, refleja aria-expanded y queda fuera de la navegación", () => {
    render(<HomeWithDock />);
    expect(document.querySelectorAll(".vita-entry-trigger")).toHaveLength(0);
    const frameOrb = homeOrb();
    expect(frameOrb.closest("nav")).toBeNull();
    expect(frameOrb.getAttribute("aria-haspopup")).toBe("dialog");
    expect(frameOrb.getAttribute("aria-expanded")).toBe("false");
    openChat(frameOrb);
    expect(frameOrb.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector('[data-vita-panel="home"]')).toBeTruthy();
    expect(state.openVoice).not.toHaveBeenCalled();
    // Escape cierra y aria-expanded vuelve a false.
    fireEvent.keyDown(screen.getByLabelText("Escribe un mensaje…"), { key: "Escape" });
    expect(document.querySelector('[data-vita-panel="home"]')).toBeNull();
    expect(frameOrb.getAttribute("aria-expanded")).toBe("false");
  });

  it("el orbe del pie compartido permite elegir un adjunto desde el mismo panel", () => {
    function HomeWithFooter() {
      const [footer, setFooter] = useState<HTMLElement | null>(null);
      return (
        <PatientFooter.Provider value={footer}>
          <HomeWithDock />
          <footer ref={setFooter} />
        </PatientFooter.Provider>
      );
    }
    render(<HomeWithFooter />);
    const footer = screen.getByRole("contentinfo");
    openChat(footer.querySelector(".hm2-dock-vita")!);
    const panel = screen.getByRole("dialog");
    const fileInput = within(panel).getByLabelText("Archivo para el chat");
    const chooseFile = vi.spyOn(fileInput, "click");
    fireEvent.click(within(panel).getByRole("button", { name: "Adjuntar al chat" }));
    const sheet = within(panel).getByRole("dialog", { name: "Adjuntar al chat" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Archivo" }));
    expect(chooseFile).toHaveBeenCalledOnce();
    expect(document.querySelectorAll('[data-vita-panel="home"]')).toHaveLength(1);
  });
});

describe("VitaEntry — panel", () => {
  it("muestra y permite descartar un aviso, y abre Explorar tras cerrar Vita", () => {
    const open = vi.fn();
    const dismiss = vi.fn();
    render(<VitaEntry module="exercise" explore={{ open, notices: [
      { id: "podcast", text: "Podcast ya está disponible.", dismiss },
    ] }} />);
    openPanelFrom("exercise");
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Podcast ya está disponible.")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Entendido" }));
    expect(dismiss).toHaveBeenCalledOnce();
    fireEvent.click(dialog.getByRole("button", { name: "Explorar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(open).toHaveBeenCalledOnce();
  });
  it("muestra ambos turnos de voz y excluye otros hilos", () => {
    testVoiceHistory.push(
      { id: "u", role: "user", text: "Pregunta hablada", threadId: "proactive-thread", channel: "voice" },
      { id: "b", role: "bot", text: "Respuesta hablada", threadId: "proactive-thread", channel: "voice" },
      { id: "x", role: "user", text: "Otro paciente", threadId: "unrelated", channel: "voice" },
    );
    try {
      render(<VitaEntry module="exercise" />);
      fireEvent.click(orb("exercise")!);
      expect(screen.getByRole("log").textContent).toContain("Pregunta habladaRespuesta hablada");
      expect(screen.queryByText("Otro paciente")).toBeNull();
    } finally { testVoiceHistory.length = 0; }
  });

  it("Escape cierra el panel y el orbe vuelve a aria-expanded=false", () => {
    render(<VitaEntry module="exercise" summary={{ day: 3 }} />);
    fireEvent.click(orb("exercise")!);
    expect(orb("exercise")!.getAttribute("aria-expanded")).toBe("true");
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(within(dialog).getByLabelText("Escribe un mensaje…"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(orb("exercise")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("muestra sugerencias rápidas del módulo y las envía con el mismo servicio", async () => {
    render(<VitaEntry module="diet" />);
    fireEvent.click(orb("diet")!);
    await act(async () => { fireEvent.click(screen.getByText("¿Qué puedo comer hoy según mi plan?")); });
    expect(sentPayload().message).toBe("¿Qué puedo comer hoy según mi plan?");
    expect(sentPayload().language).toBe("es");
  });

  it("descarta del resumen claves y valores personales aunque el llamador los pase", async () => {
    render(<VitaEntry module="profile" summary={{
      language: "es", nombre: PERSONAL.nombre, email: PERSONAL.email, phone: PERSONAL.telefono,
      document: PERSONAL.cedula, address: "Calle 1", patientId: PERSONAL.id, note: PERSONAL.email,
    }} />);
    fireEvent.click(orb("profile")!);
    await act(async () => { fireEvent.click(screen.getByText("¿Cómo uso mejor la app?")); });
    expect(sentPayload().moduleContext).toEqual({ module: "profile", summary: { language: "es" } });
  });

  it("la voz recibe el mismo contexto acotado del módulo de origen", () => {
    render(<VitaEntry module="diet" summary={{ mealsLogged: 2, mealsTotal: 4, nombre: PERSONAL.nombre }} />);
    fireEvent.click(orb("diet")!);
    fireEvent.click(screen.getByLabelText("Hablar con Vita"));
    expect(state.openVoice).toHaveBeenCalledTimes(1);
    expect(readVitaVoiceOrigin()).toEqual({ module: "diet", summary: { mealsLogged: 2, mealsTotal: 4 } });
  });

  it("al reabrir, omite el turno redactado sin mostrar respuestas de relleno", async () => {
    const first = render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    fireEvent.change(screen.getByLabelText("Escribe un mensaje…"), { target: { value: "Me llamo Ana Torres" } });
    await act(async () => { fireEvent.click(screen.getByLabelText("Enviar")); });
    expect(screen.getByText("Me llamo Ana Torres")).toBeTruthy();
    expect(screen.getByText("Prueba un paso pequeño hoy.")).toBeTruthy();
    first.unmount();
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    expect(screen.queryByText("Me llamo Ana Torres")).toBeNull();
    expect(screen.queryByText("Mensaje enviado. Tu texto no se guarda en este dispositivo.")).toBeNull();
    // La respuesta a un texto libre tampoco se restaura.
    expect(screen.queryByText("Prueba un paso pequeño hoy.")).toBeNull();
    expect(screen.queryByText("Respuesta no guardada en este dispositivo.")).toBeNull();
    const raw = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
      .filter((key) => key.startsWith("wellness.vita."))
      .map((key) => localStorage.getItem(key)).join(" ");
    expect(raw).toContain('"redacted":true');
    expect(raw).not.toMatch(/Ana|Torres|Prueba un paso pequeño/);
  });

  it("pinta los fragmentos y consolida el texto final en una sola respuesta", async () => {
    let emit: (token: string) => void;
    let complete: (result: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce((_message, _thread, _language, _attachments, _signal, options) => {
      emit = options!.onToken!;
      return new Promise((resolve) => { complete = resolve; });
    });
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    fireEvent.change(screen.getByLabelText("Escribe un mensaje…"), { target: { value: "Hola" } });
    fireEvent.click(screen.getByLabelText("Enviar"));
    act(() => emit("Hola, "));
    expect(screen.getByText("Hola,", { exact: true })).toBeTruthy();
    act(() => emit("soy Vita"));
    await act(async () => { await new Promise(resolve => requestAnimationFrame(resolve)); });
    expect(screen.getByText("Hola, soy Vita")).toBeTruthy();
    await act(async () => complete({ reply: "Hola, soy Vita.", threadId: "thread" }));
    expect(screen.getByText("Hola, soy Vita.")).toBeTruthy();
    expect(screen.queryByText("Hola, soy Vita")).toBeNull();
  });

  it("resalta solo la respuesta recibida con el panel abierto, nunca el historial restaurado", async () => {
    const fresh = () => document.querySelectorAll(".vita-msg-fresh");
    const first = render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    await act(async () => { fireEvent.click(screen.getByText("¿Qué me conviene priorizar hoy?")); });
    expect(fresh()).toHaveLength(1);
    expect(fresh()[0].textContent).toContain("Prueba un paso pequeño hoy.");
    // Al cerrar y reabrir no se repite.
    fireEvent.click(screen.getByLabelText("Cerrar Vita"));
    fireEvent.click(orb("home")!);
    expect(screen.getByText("Prueba un paso pequeño hoy.")).toBeTruthy();
    expect(fresh()).toHaveLength(0);
    // Un remontaje restaura el historial sin resalte.
    first.unmount();
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    expect(screen.getByText("Prueba un paso pequeño hoy.")).toBeTruthy();
    expect(fresh()).toHaveLength(0);
  });

  it("no resalta una respuesta que llega con el panel cerrado ni un turno fallido", async () => {
    let complete: (result: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    fireEvent.click(screen.getByText("¿Qué me conviene priorizar hoy?"));
    fireEvent.click(screen.getByLabelText("Cerrar Vita"));
    await act(async () => complete({ reply: "Respuesta en segundo plano.", threadId: "thread" }));
    fireEvent.click(orb("home")!);
    expect(screen.getByText("Respuesta en segundo plano.")).toBeTruthy();
    expect(document.querySelector(".vita-msg-fresh")).toBeNull();
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error("503"));
    fireEvent.change(screen.getByLabelText("Escribe un mensaje…"), { target: { value: "Otra" } });
    await act(async () => { fireEvent.click(screen.getByLabelText("Enviar")); });
    expect(await screen.findByText(/no está disponible/)).toBeTruthy();
    expect(document.querySelector(".vita-msg-fresh")).toBeNull();
  });

  it("cancela el turno, descarta el borrador e ignora los fragmentos tardíos", async () => {
    let signal: AbortSignal;
    let emit: (token: string) => void;
    let complete: (result: Awaited<ReturnType<typeof sendChatMessage>>) => void;
    vi.mocked(sendChatMessage).mockImplementationOnce((_message, _thread, _language, _attachments, requestSignal, options) => {
      signal = requestSignal!;
      emit = options!.onToken!;
      return new Promise((resolve) => { complete = resolve; });
    });
    const { result } = renderHook(() => useVitaConversation("home"));
    let send: Promise<boolean>;
    act(() => { send = result.current.send({ text: "Hola" }); });
    expect(result.current.thinking).toBe(true);
    act(() => emit("Primera parte"));
    expect(result.current.thinking).toBe(false);
    expect(result.current.pending).toBe(true);
    act(result.current.cancel);
    expect(signal!.aborted).toBe(true);
    expect(result.current.pending).toBe(false);
    await act(async () => {
      emit(" texto tardío");
      complete({ reply: "Respuesta tardía", threadId: "thread" });
      await expect(send!).resolves.toBe(false);
    });
    expect(result.current.messages.map(({ text }) => text)).toEqual(["Hola"]);
  });

  it("adjunta una imagen y la envía como adjunto del turno", async () => {
    render(<VitaEntry module="diet" />);
    fireEvent.click(orb("diet")!);
    const input = document.querySelector("input[data-vita-file-input]") as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["png"], "plato.png", { type: "image/png" })] } });
    });
    await waitFor(() => expect(screen.getByText("Imagen adjunta")).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByLabelText("Enviar")); });
    expect(sentPayload().attachments).toEqual(["att-1"]);
    expect(sentPayload().message).toBe("Ayúdame a entender estos archivos.");
  });

  it("un fallo del servicio muestra indisponibilidad sin respuesta inventada", async () => {
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error("503"));
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    await act(async () => { fireEvent.click(screen.getByText("¿Qué me conviene priorizar hoy?")); });
    expect(await screen.findByText(/no está disponible/)).toBeTruthy();
  });

  it("minimiza a pestaña compacta persistente y se restaura al tocarla", () => {
    render(<VitaEntry module="home" />);
    fireEvent.click(orb("home")!);
    fireEvent.click(screen.getByLabelText("Minimizar Vita"));
    expect(localStorage.getItem(VITA_DOCK_KEY)).toBe("minimized");
    const tab = screen.getByLabelText("Mostrar a Vita");
    expect(orb("home")).toBeNull();
    fireEvent.click(tab);
    expect(localStorage.getItem(VITA_DOCK_KEY)).toBe("expanded");
  });
});

describe("VitaEntry — aviso proactivo", () => {
  it("aparece como máximo una vez por día local y se puede descartar", () => {
    vi.useFakeTimers();
    const first = render(<VitaEntry module="home" />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText("Estoy aquí si quieres repasar tu día conmigo.")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Descartar aviso de Vita"));
    expect(screen.queryByText("Estoy aquí si quieres repasar tu día conmigo.")).toBeNull();
    first.unmount();
    render(<VitaEntry module="diet" />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText("Estoy aquí si quieres repasar tu día conmigo.")).toBeNull();
  });

  it("reserva la nube para una tarea con datos y no envía al abrirla", () => {
    vi.useFakeTimers();
    function InFooter({ module, meal }: { module: ComponentProps<typeof VitaEntry>["module"]; meal?: string }) {
      const [footer, setFooter] = useState<HTMLElement | null>(null);
      return (
        <PatientFooter.Provider value={footer}>
          <VitaBubbleHost key={module} source={module} blocked={false} />
          <VitaEntry module={module} companion={{ meal }} />
          <footer ref={setFooter} />
        </PatientFooter.Provider>
      );
    }
    for (const module of ["profile", "privacy", "notifications"] as const) {
      const view = render(<InFooter module={module} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.queryByText("Estoy aquí si quieres repasar tu día conmigo.")).toBeNull();
      view.unmount();
    }
    const diet = render(<InFooter module="diet" />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByLabelText("Descartar aviso de Vita")).toBeNull();
    diet.rerender(<InFooter module="diet" meal="Almuerzo" />);
    act(() => { vi.advanceTimersByTime(1500); });
    fireEvent.click(screen.getByRole("button", { name: /Almuerzo · ¿Vemos el plato de tu plan/ }));
    expect(screen.getByLabelText("Cerrar Vita")).toBeTruthy();
    expect(sendChatMessage).not.toHaveBeenCalled();
  });
});
