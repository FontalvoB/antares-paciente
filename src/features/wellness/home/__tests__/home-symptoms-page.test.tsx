import type { ChangeEvent, ComponentProps, ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../../utils/apiClient";
import { HomeSymptomsPage } from "../HomeSymptomsPage";

const state = vi.hoisted(() => ({
  session: "owner-1" as string | null,
  report: vi.fn(),
  ids: 0,
  treatments: [] as { id: string; name: string; status: string }[],
  toast: vi.fn(),
  goBack: vi.fn(),
  openPanic: vi.fn(),
  capabilities: { canManage: true, owner: "owner-1" as string | null, isLoading: false },
}));

vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string) => key;
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({ showToast: state.toast, goBack: state.goBack, openPanic: state.openPanic }),
}));
vi.mock("../../../../hooks/useMedicationCapabilities", () => ({ useMedicationCapabilities: () => state.capabilities }));
vi.mock("../../../../utils/authApi", () => ({ getAccessToken: () => "token" }));
vi.mock("../../../../utils/sessionIdentity", () => ({ sessionUserId: () => state.session }));
vi.mock("../../../../utils/medicationMonitoringApi", () => ({ reportMyEffect: state.report }));
vi.mock("../../../../utils/medicationInsightsApi", () => ({
  fetchMyEffectInsights: () => new Promise(() => {}),
  fetchMySupplementInsights: () => new Promise(() => {}),
}));
vi.mock("../../../../utils/medicationsApi", () => ({ createMedicationRequestId: () => `req-${++state.ids}` }));
vi.mock("../../../../hooks/useDailyMedications", () => ({
  useDailyMedications: () => ({ data: { treatments: state.treatments } }),
}));
vi.mock("@ionic/react", () => {
  type Field = { label?: string; value?: string; disabled?: boolean; placeholder?: string; className?: string;
    onIonInput?: (event: { detail: { value: string } }) => void; onKeyDown?: ComponentProps<"input">["onKeyDown"] };
  const change = (handler: Field["onIonInput"]) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    handler?.({ detail: { value: event.target.value } });
  return {
    IonIcon: () => null,
    IonSpinner: () => <span data-testid="spinner" />,
    IonSkeletonText: () => <span data-testid="skeleton" />,
    IonInput: ({ label, value, disabled, onIonInput, className, onKeyDown }: Field) =>
      <input aria-label={label} value={value ?? ""} disabled={disabled} className={className}
        onKeyDown={onKeyDown} onChange={change(onIonInput)} />,
    IonTextarea: ({ label, value, disabled, onIonInput }: Field) =>
      <textarea aria-label={label} value={value ?? ""} disabled={disabled} onChange={change(onIonInput)} />,
    // El segmento real emite ionChange; aquí cada pestaña es un botón que lo emite.
    IonSegment: ({ children, value, onIonChange, "aria-label": label }: { children: ReactNode; value: string; "aria-label"?: string;
      onIonChange: (event: { detail: { value: string } }) => void }) => (
      <div role="tablist" aria-label={label} data-value={value} onClick={(event) => {
        const tab = (event.target as HTMLElement).closest<HTMLElement>("[data-segment]");
        if (tab) onIonChange({ detail: { value: tab.dataset.segment ?? "" } });
      }}>{children}</div>
    ),
    IonSegmentButton: ({ children, value }: { children: ReactNode; value: string }) =>
      <button type="button" role="tab" data-segment={value}>{children}</button>,
    IonButton: ({ children, className, disabled, onClick, type }: ComponentProps<"button">) =>
      <button type={type ?? "button"} {...{ className, disabled, onClick }}>{children}</button>,
  };
});

let queryClient: QueryClient;
// Sin animaciones: evitan AbortError de WAAPI en happy-dom al desmontar la vista.
const mount = () => render(
  <MotionConfig skipAnimations>
    <QueryClientProvider client={queryClient}>
      <HomeSymptomsPage />
    </QueryClientProvider>
  </MotionConfig>,
);
const sheet = () => within(document.body);
const submit = () => fireEvent.click(sheet().getByRole("button", { name: /Enviar reporte|Reintentar/ }));
const flush = () => act(async () => { await Promise.resolve(); });
const setOnline = (online: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

beforeEach(() => {
  queryClient = new QueryClient();
  state.session = "owner-1";
  state.ids = 0;
  state.treatments = [];
  state.report.mockReset();
  state.toast.mockReset();
  state.goBack.mockReset();
  state.openPanic.mockReset();
  state.capabilities = { canManage: true, owner: "owner-1", isLoading: false };
  setOnline(true);
});
afterEach(() => cleanup());

describe("Registrar síntomas", () => {
  it("es una vista completa: título h1 con foco, sin diálogo ni botón Cerrar", () => {
    mount();
    const title = screen.getByRole("heading", { level: 1, name: "Síntomas" });
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull();
  });

  it("dos pestañas, Registrar y Reportes; lo escrito sigue ahí al volver", () => {
    mount();
    const tabs = screen.getByRole("tablist", { name: "Secciones de síntomas" });
    expect(within(tabs).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Registrar", "Reportes"]);
    expect(tabs.dataset.value).toBe("register");
    fireEvent.click(sheet().getByRole("button", { name: "Mareo" }));
    fireEvent.change(sheet().getByLabelText("Síntoma"), { target: { value: "Picazón" } });

    fireEvent.click(within(tabs).getByRole("tab", { name: "Reportes" }));
    expect(screen.getByRole("tablist").dataset.value).toBe("reports");
    expect(sheet().queryByRole("button", { name: "Enviar reporte" })).toBeNull();
    // El resumen aún carga: esqueleto, no un formulario a medias.
    expect(screen.getAllByTestId("skeleton").length).toBeGreaterThan(0);

    fireEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: "Registrar" }));
    expect(sheet().getByRole("button", { name: "Mareo" }).getAttribute("aria-pressed")).toBe("true");
    expect((sheet().getByLabelText("Síntoma") as HTMLInputElement).value).toBe("Picazón");
  });

  it("sin permiso del módulo solo muestra el aviso y el SOS", () => {
    state.capabilities = { canManage: false, owner: "owner-1", isLoading: false };
    mount();
    expect(screen.getByText("Tu equipo de salud verá este reporte.")).toBeTruthy();
    expect(screen.queryByLabelText("Síntoma")).toBeNull();
    expect(screen.getByText("Si es una urgencia, usa SOS.")).toBeTruthy();
    expect(screen.queryByText("Abrir SOS")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("mientras confirma el permiso muestra la carga, no el aviso de respaldo", () => {
    state.capabilities = { canManage: false, owner: "owner-1", isLoading: true };
    mount();
    expect(screen.getByRole("status", { name: "Cargando…" })).toBeTruthy();
    expect(screen.queryByText("Abrir SOS")).toBeNull();
  });

  it("muestra el aviso, el SOS y los síntomas frecuentes; un atajo se marca y se puede quitar", () => {
    mount();
    expect(sheet().getByText("Tu equipo de salud verá este reporte.")).toBeTruthy();
    expect(sheet().getByText("Si es una urgencia, usa SOS.")).toBeTruthy();
    const presets = within(sheet().getByRole("group", { name: "¿Qué sientes?" })).getAllByRole("button");
    expect(presets.map((preset) => preset.textContent))
      .toEqual(["Dolor de cabeza", "Fatiga", "Mareo", "Náuseas", "Hambre", "Insomnio"]);
    const fatigue = sheet().getByRole("button", { name: "Fatiga" });
    fireEvent.keyDown(fatigue, { key: " " });
    // AWA-246: los atajos son de selección múltiple; el campo queda para uno propio.
    expect(fatigue.getAttribute("aria-pressed")).toBe("true");
    expect((sheet().getByLabelText("Síntoma") as HTMLInputElement).value).toBe("");
    fireEvent.click(fatigue);
    expect(fatigue.getAttribute("aria-pressed")).toBe("false");
  });

  it("intensidad leve por defecto; Intenso destaca el mismo aviso SOS", () => {
    mount();
    expect((sheet().getByRole("radio", { name: /Leve/ }) as HTMLInputElement).checked).toBe(true);
    expect(sheet().getAllByText("Si es una urgencia, usa SOS.")).toHaveLength(1);
    fireEvent.click(sheet().getByRole("radio", { name: /Intenso/ }));
    expect(sheet().getAllByText("Si es una urgencia, usa SOS.")).toHaveLength(2);
    expect(sheet().queryByText("Abrir SOS")).toBeNull();
  });

  it("sin síntoma no envía y pide elegir o escribir", () => {
    mount();
    submit();
    expect(sheet().getByRole("alert").textContent).toBe("Elige o escribe qué sientes.");
    // ion-input traduce estas clases a aria-invalid/aria-describedby en el <input> nativo.
    expect(sheet().getByLabelText("Síntoma").className).toBe("ion-invalid ion-touched");
    expect(state.report).not.toHaveBeenCalled();
    fireEvent.click(sheet().getByRole("button", { name: "Mareo" }));
    expect(sheet().queryByRole("alert")).toBeNull();
  });

  it("envía el contrato existente, invalida los reportes y confirma en la vista; «Listo» vuelve", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    let resolve!: () => void;
    state.report.mockReturnValue(new Promise<void>((done) => { resolve = done; }));
    mount();
    fireEvent.change(sheet().getByLabelText("Síntoma"), { target: { value: "  Dolor de espalda " } });
    fireEvent.click(sheet().getByRole("radio", { name: /Moderado/ }));
    // Medicamento y nota quedan plegados hasta que se piden.
    expect(sheet().queryByLabelText("Detalles (opcional)")).toBeNull();
    const more = sheet().getByRole("button", { name: "Agregar una nota" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    fireEvent.change(sheet().getByLabelText("Detalles (opcional)"), { target: { value: " Desde la mañana " } });
    // Plegado, el botón dice que hay algo agregado y la nota igual se envía.
    fireEvent.click(more);
    expect(sheet().getByRole("button", { name: "Medicamento o nota agregados" }).getAttribute("aria-expanded")).toBe("false");
    submit();
    expect(sheet().getByRole("button", { name: "Enviando…" })).toHaveProperty("disabled", true);
    expect(sheet().getByRole("button", { name: "Mareo" })).toHaveProperty("disabled", true);
    expect(state.report).toHaveBeenCalledWith("owner-1", {
      treatmentId: null, symptom: "Dolor de espalda", symptoms: ["Dolor de espalda"], severity: "moderate",
      notes: "Desde la mañana", clientRequestId: "req-1",
    });
    await act(async () => { resolve(); });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["medications", "effects", "owner-1"] });
    expect(sheet().getByRole("heading", { name: "Reporte enviado" })).toBe(document.activeElement);
    expect(sheet().getByText("Dolor de espalda")).toBeTruthy();
    expect(sheet().getByText("Moderado")).toBeTruthy();
    expect(sheet().queryByText("Abrir SOS")).toBeNull();
    fireEvent.click(sheet().getByRole("button", { name: "Listo" }));
    expect(state.goBack).toHaveBeenCalledTimes(1);
  });

  it("«Registrar otro» vuelve a un formulario limpio con un id nuevo", async () => {
    state.report.mockResolvedValue(undefined);
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Hambre" }));
    submit();
    await flush();
    fireEvent.click(sheet().getByRole("button", { name: "Registrar otro" }));
    expect((sheet().getByLabelText("Síntoma") as HTMLInputElement).value).toBe("");
    fireEvent.click(sheet().getByRole("button", { name: "Hambre" }));
    submit();
    await flush();
    expect(state.report.mock.calls.map(([, body]) => body.clientRequestId)).toEqual(["req-1", "req-2"]);
  });

  it("tras enviar, «Ver mis reportes» abre Reportes y deja Registrar limpio", async () => {
    state.report.mockResolvedValue(undefined);
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Hambre" }));
    submit();
    await flush();
    fireEvent.click(sheet().getByRole("button", { name: "Ver mis reportes" }));
    expect(screen.getByRole("tablist").dataset.value).toBe("reports");
    fireEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: "Registrar" }));
    expect(sheet().getByRole("button", { name: "Hambre" }).getAttribute("aria-pressed")).toBe("false");
    expect(sheet().getByRole("button", { name: "Enviar reporte" })).toBeTruthy();
  });

  it("sin señal conserva el reporte y el reintento reutiliza el mismo id", async () => {
    state.report.mockRejectedValueOnce(new ApiError({ message: "x", errorType: "network" }))
      .mockRejectedValueOnce(new ApiError({ message: "x", errorType: "TIMEOUT" }))
      .mockRejectedValueOnce(new ApiError({ message: "x", status: 500 }))
      .mockResolvedValueOnce(undefined);
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Insomnio" }));
    submit();
    await flush();
    expect(sheet().getByRole("alert").textContent)
      .toBe("Sin conexión. Tu reporte sigue aquí; envíalo cuando vuelva la señal.");
    expect(sheet().getByRole("button", { name: "Insomnio" }).getAttribute("aria-pressed")).toBe("true");
    submit();
    await flush();
    expect(sheet().getByRole("alert").textContent)
      .toBe("No recibimos respuesta. Tu reporte sigue aquí; inténtalo de nuevo.");
    submit();
    await flush();
    expect(sheet().getByRole("alert").textContent).toBe("No pudimos enviar el reporte. Inténtalo de nuevo.");
    submit();
    await flush();
    expect(state.report.mock.calls.map(([, body]) => body.clientRequestId)).toEqual(["req-1", "req-1", "req-1", "req-1"]);
    expect(sheet().getByText("Reporte enviado")).toBeTruthy();
  });

  it("si cambian los datos tras un error, el reintento usa un id nuevo", async () => {
    state.report.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(undefined);
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Náuseas" }));
    submit();
    await flush();
    fireEvent.click(sheet().getByRole("radio", { name: /Intenso/ }));
    submit();
    await flush();
    expect(state.report.mock.calls.map(([, body]) => body.clientRequestId)).toEqual(["req-1", "req-2"]);
    expect(sheet().getAllByText("Si es una urgencia, usa SOS.")).toHaveLength(1);
  });

  it("avisa sin conexión antes de enviar", () => {
    setOnline(false);
    mount();
    expect(sheet().getByRole("status").textContent)
      .toBe("Estás sin conexión. Puedes llenar el reporte y enviarlo cuando vuelva la señal.");
    act(() => { setOnline(true); window.dispatchEvent(new Event("online")); });
    expect(sheet().queryByRole("status")).toBeNull();
  });

  it("no envía ni confirma si la sesión ya es de otra cuenta", async () => {
    state.report.mockImplementation(async () => { state.session = "other"; });
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Mareo" }));
    state.session = "other";
    submit();
    expect(state.report).not.toHaveBeenCalled();
    state.session = "owner-1";
    submit();
    await flush();
    expect(state.report).toHaveBeenCalledTimes(1);
    expect(sheet().queryByText("Reporte enviado")).toBeNull();
  });

  it("Enter en «Síntoma» no envía: con texto lo agrega como ficha; vacío pasa a la intensidad", () => {
    mount();
    const input = sheet().getByLabelText("Síntoma") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Dolor de espalda" } });
    const enter = () => {
      const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
      act(() => { input.dispatchEvent(event); });
      return event;
    };
    expect(enter().defaultPrevented).toBe(true);
    expect(sheet().getByRole("button", { name: "Dolor de espalda" }).getAttribute("aria-pressed")).toBe("true");
    expect(input.value).toBe("");
    expect(sheet().getByText("1 elegido")).toBeTruthy();
    expect(enter().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(sheet().getByRole("radio", { name: /Leve/ }));
    expect(state.report).not.toHaveBeenCalled();
  });

  it("con varios síntomas cuenta los elegidos y pregunta la intensidad en general", () => {
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Mareo" }));
    fireEvent.click(sheet().getByRole("button", { name: "Fatiga" }));
    expect(sheet().getByText(/elegidos$/)).toBeTruthy();
    expect(sheet().getByRole("group", { name: "¿Qué tan fuerte es, en general?" })).toBeTruthy();
  });

  it("si se sale de la vista mientras envía, confirma con un toast", async () => {
    let resolve!: () => void;
    state.report.mockReturnValue(new Promise<void>((done) => { resolve = done; }));
    const view = mount();
    fireEvent.click(sheet().getByRole("button", { name: "Fatiga" }));
    submit();
    view.unmount();
    await act(async () => { resolve(); });
    expect(state.toast).toHaveBeenCalledWith("Reporte guardado", "ok");
  });

  it("el medicamento se elige con fichas que muestran el nombre completo", async () => {
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Agregar una nota" }));
    expect(sheet().queryByRole("group", { name: "Medicamento asociado (opcional)" })).toBeNull();
    cleanup();
    const long = "0.5 ML vitamin K1 2 MG/ML Injection";
    state.treatments = [{ id: "t1", name: "Metformina", status: "active" }, { id: "t2", name: "Antiguo", status: "ended" },
      { id: "t3", name: long, status: "active" }];
    state.report.mockResolvedValue({});
    mount();
    fireEvent.click(sheet().getByRole("button", { name: "Agregar medicamento o nota" }));
    const group = sheet().getByRole("group", { name: "Medicamento asociado (opcional)" });
    expect(within(group).getAllByRole("radio").map((radio) => radio.closest("label")?.textContent))
      .toEqual(["Ninguno", "Metformina", long]);
    expect((within(group).getByRole("radio", { name: "Ninguno" }) as HTMLInputElement).checked).toBe(true);
    // Junto a la elección va el aviso de que no indica la causa.
    expect(within(group).getByText("Elegirlo al reportar no significa que sea la causa.")).toBeTruthy();
    fireEvent.click(within(group).getByRole("radio", { name: long }));
    expect((within(group).getByRole("radio", { name: long }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(sheet().getByRole("button", { name: "Hambre" }));
    submit();
    await flush();
    expect(state.report).toHaveBeenCalledWith("owner-1", expect.objectContaining({ treatmentId: "t3", symptoms: ["Hambre"] }));
  });
});
