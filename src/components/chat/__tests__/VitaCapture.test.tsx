import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { normalizeVitaActions } from "../../../utils/vitaActions";
import { ApiError } from "../../../utils/apiClient";
import { VitaActions } from "../VitaActions";

const mock = vi.hoisted(() => ({ api: vi.fn(), owner: "a", edit: vi.fn(), refresh: vi.fn(), event: vi.fn() }));
vi.mock("../../../services/chat/vita-voice-events", () => ({ voiceEvent: mock.event }));
vi.mock("../../../services/chat/vita-refresh", () => ({ refreshVitaCapture: mock.refresh }));
vi.mock("../../../context/AppContext", () => ({ useApp: () => ({ navigate: vi.fn() }) }));
vi.mock("../../../utils/apiClient", async original => ({ ...await original<object>(), apiFetch: mock.api }));
vi.mock("../../../utils/sessionIdentity", () => ({ sessionUserId: () => mock.owner }));
vi.mock("../../../utils/legalConsents", () => ({ requireLegalConsent: vi.fn(), assertLegalConsentOwner: vi.fn(), isLegalConsentError: () => false }));
vi.mock("../../../i18n/I18nContext", () => ({ useI18n: () => ({ lang: "es", t: (s: string) => s }) }));
vi.mock("@ionic/react", async () => {
  const { createElement } = await import("react");
  return {
    IonButton: ({ children, onClick }: React.ComponentProps<"button">) => createElement("button", { onClick }, children),
    IonIcon: () => null, IonSpinner: () => null,
  };
});

const proposal = (additional = false) => ({
  type: "capture_proposal" as const, proposalId: "test-only", kind: "record_water" as const,
  resumen: "Agua", campos: { amountMl: 250 }, expiresAt: new Date(Date.now() + 60000).toISOString(),
  requiresAdditionalConfirmation: additional,
});
const tap = (label: string) => fireEvent.click(screen.getByRole("button", { name: label }));
const receipt = { receiptId: "receipt", entityId: "entity", entityType: "water" };
beforeEach(() => {
  mock.owner = "a";
  mock.api.mockReset().mockResolvedValue(receipt);
  mock.edit.mockClear();
  mock.event.mockClear();
  mock.refresh.mockClear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("permite solo campos de presentación y deduplica el identificador opaco", () => {
  const p = proposal();
  expect(normalizeVitaActions([{ ...p, campos: { ...p.campos, patientId: "hidden" } }, p])).toEqual([p]);
  expect(normalizeVitaActions([{ ...p, campos: {} }, { ...p, kind: "other" },
    { ...p, requiresAdditionalConfirmation: "yes" }, { ...p, expiresAt: "" }])).toEqual([]);
});

it.each(["Editar", "Cancelar"])("%s no confirma ni expone el identificador", async label => {
  render(<VitaActions actions={[proposal()]} onEdit={mock.edit} />);
  expect(document.body.textContent).not.toContain("test-only");
  await act(async () => { tap(label); });
  expect(mock.edit).toHaveBeenCalledTimes(label === "Editar" ? 1 : 0);
  expect(mock.api).not.toHaveBeenCalled();
  expect(screen.queryByText("Confirmar")).toBeNull();
});

it("exige dos decisiones ante un valor inusual y envía únicamente la decisión", async () => {
  render(<VitaActions actions={[proposal(true)]} channel="voice" />);
  tap("Confirmar");
  expect(mock.api).not.toHaveBeenCalled();
  tap("Sí, el valor es correcto");
  await screen.findByText("Registro guardado");
  expect(mock.api).toHaveBeenCalledTimes(1);
  expect(mock.api.mock.calls[0][0]).toBe("/api/v1/vita/me/capture/confirm");
  expect(mock.api.mock.calls[0][1].body).toEqual({ proposalId: "test-only", confirmed: true, confirmedUnusual: true });
  expect(screen.queryByText("Deshacer")).toBeNull();
});

it("bloquea el doble toque y reintenta sin cambiar la propuesta si falta comprobante", async () => {
  mock.api.mockResolvedValueOnce({});
  render(<VitaActions actions={[proposal()]} />);
  const button = screen.getByText("Confirmar");
  act(() => { fireEvent.click(button); fireEvent.click(button); });
  await screen.findByText("Reintentar");
  expect(mock.api).toHaveBeenCalledTimes(1);
  expect(mock.refresh).not.toHaveBeenCalled();
  tap("Reintentar");
  await screen.findByText("Registro guardado");
  await waitFor(() => expect(mock.refresh).toHaveBeenCalledExactlyOnceWith("a", "receipt", "record_water"));
  expect(mock.api.mock.calls[1][1].body).toEqual(mock.api.mock.calls[0][1].body);
});

it("vence sin otro toque y no permite confirmar desde otra cuenta", () => {
  vi.useFakeTimers();
  const p = proposal();
  const view = render(<VitaActions actions={[p]} />);
  act(() => vi.advanceTimersByTime(60001));
  expect(screen.getByText(/propuesta venció/)).toBeTruthy();
  mock.owner = "b";
  view.rerender(<VitaActions actions={[p]} />);
  expect(document.body.textContent).toBe("");
  expect(mock.api).not.toHaveBeenCalled();
});

it.each([403, 404, 422])("no ofrece reintentar ante %i", async status => {
  mock.api.mockRejectedValueOnce(new ApiError({ status, message: "test" }));
  render(<VitaActions actions={[proposal()]} />);
  tap("Confirmar");
  await waitFor(() => expect(screen.getByText(/No se puede guardar|propuesta venció/)).toBeTruthy());
  expect(screen.queryByText("Reintentar")).toBeNull();
});

it.each(["chat", "voice"] as const)("sin mililitros en %s solo permite corregir o cancelar", async channel => {
  const p = { ...proposal(), campos: { observedAt: "2026-12-12T12:00:00Z" } };
  render(<VitaActions channel={channel} actions={[p]} onEdit={mock.edit} />);
  expect(screen.getByText("Faltan datos para guardar")).toBeTruthy();
  expect(screen.getAllByRole("button").map(button => button.textContent)).toEqual(["Editar", "Cancelar"]);
  await act(async () => tap("Editar"));
  expect(mock.edit).toHaveBeenCalledOnce();
  expect(mock.api).not.toHaveBeenCalled();
});

it.each(["chat", "voice"] as const)("con mililitros en %s muestra la cantidad y permite confirmar", async channel => {
  render(<VitaActions channel={channel} actions={[proposal()]} />);
  expect(screen.getByText("250")).toBeTruthy();
  tap("Confirmar");
  await screen.findByText("Registro guardado");
  expect(mock.api).toHaveBeenCalledOnce();
});

it.each(["2026-02-29", "2026-02-31", "2026-04-31", "2024-02-29"])("valida el calendario de %s en tarjeta y servicio", async localDate => {
  const { confirmCapture } = await import("../../../services/chat/vita-capture");
  const p = { ...proposal(), kind: "close_day" as const, campos: { localDate } };
  render(<VitaActions actions={[p]} />);
  if (localDate === "2024-02-29") {
    expect(screen.getByText("Confirmar")).toBeTruthy();
  } else {
    expect(screen.queryByText("Confirmar")).toBeNull();
    expect(await confirmCapture(p, false, { owner: "a", signal: new AbortController().signal, language: "es" }, "chat")).toBe("blocked");
    expect(mock.api).not.toHaveBeenCalled();
  }
});

const events = () => mock.event.mock.calls.map(([stage, code, details]) => [stage, code, details.tool]);

it("por voz registra tarjeta, confirmación y recibo sin datos del registro", async () => {
  render(<VitaActions actions={[proposal()]} channel="voice" />);
  tap("Confirmar");
  await screen.findByText("Registro guardado");
  expect(events()).toEqual([
    ["card_shown", "shown", "record_water"], ["confirm", "confirmed", "record_water"], ["receipt", "received", "record_water"],
  ]);
  expect(JSON.stringify(mock.event.mock.calls)).not.toMatch(/Agua|250|test-only|entity/);
});

it("por voz distingue el tiempo agotado", async () => {
  mock.api.mockRejectedValue(new ApiError({ message: "tarde", errorType: "TIMEOUT" }));
  render(<VitaActions actions={[proposal()]} channel="voice" />);
  tap("Confirmar");
  await screen.findByText("No se pudo completar la acción.");
  expect(events().at(-1)).toEqual(["receipt", "timeout", "record_water"]);
});

it("por voz registra el rechazo y el fallo del recibo", async () => {
  mock.api.mockRejectedValue(new ApiError({ message: "caída", status: 503 }));
  const { unmount } = render(<VitaActions actions={[proposal()]} channel="voice" />);
  tap("Confirmar");
  await screen.findByText("No se pudo completar la acción.");
  expect(events().at(-1)).toEqual(["receipt", "error", "record_water"]);
  unmount();
  render(<VitaActions actions={[proposal()]} channel="voice" />);
  await act(async () => { tap("Cancelar"); });
  expect(events().at(-1)).toEqual(["confirm", "declined", "record_water"]);
});

it("por chat no registra etapas de voz", async () => {
  render(<VitaActions actions={[proposal()]} />);
  tap("Confirmar");
  await screen.findByText("Registro guardado");
  expect(mock.event).not.toHaveBeenCalled();
});
