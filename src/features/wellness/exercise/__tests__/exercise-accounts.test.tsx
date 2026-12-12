import { setVitaWorkout } from "../../../../services/chat/vita-workout";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { I18nProvider } from "../../../../i18n/I18nContext";
import { WellnessExercise } from "../WellnessExercise";

const data = vi.hoisted(() => ({
  account: "A", date: "2026-12-12", say: vi.fn(), dismiss: vi.fn(), submit: vi.fn(), saved: false,
}));

vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({ user: null, navigate: vi.fn(), showToast: vi.fn() }),
}));
vi.mock("../../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../WellnessGuidance", () => ({ WellnessGuidance: () => null }));
vi.mock("../../vita", () => ({
  VitaEntry: ({ companion }: { companion?: { completed?: boolean } }) =>
    companion?.completed ? <div data-testid="celebration" /> : null,
  vitaBubble: { say: (value: unknown) => { data.say(value); return data.dismiss; } },
}));
vi.mock("../../calendar/motor-plan-api", async (original) => ({
  ...(await original<typeof import("../../calendar/motor-plan-api")>()),
  motorPlanUserId: () => data.account,
}));
vi.mock("../../protocol/protocol-rewards-api", async (original) => ({
  ...(await original<typeof import("../../protocol/protocol-rewards-api")>()),
  submitProtocolStep: data.submit,
}));
vi.mock("../../protocol/useProtocolRewards", () => ({
  useProtocolRewards: () => ({
    snapshot: { today: { localDate: data.date, steps: data.saved ? { exercise: 10 } : {} }, history: [] },
  }),
}));
vi.mock("../../calendar/useMotorDay", () => {
  const text = { es: "Caminata", en: "Walk" };
  const guide = { n: text.es, s: ["a", "b", "c"], m: "", b: "", e: "", h: "" };
  const item = { id: "walk", minutes: 3, lowImpact: true, description: text, guide: { es: guide, en: guide } };
  return { useMotorDay: () => ({
    kind: "ready",
    day: {
      why: [{ es: "Sesión suave", en: "Light session" }],
      today: 40, todayLocalDate: data.date, status: { state: "active" },
      exercise: {
        type: "C", name: text, minutes: 6, week: 6, phase: { name: text, level: 0 },
        items: [item, item], nextUnlocks: [],
      },
    },
  }) };
});

function open(account: string) {
  data.account = account;
  return render(<I18nProvider><WellnessExercise /></I18nProvider>);
}
const tap = (label: string) => fireEvent.click(screen.getByText(label));
const advance = (seconds: number) => act(() => {
  vi.setSystemTime(Date.now() + seconds * 1000 - 500);
  vi.advanceTimersByTime(500);
});

beforeEach(() => {
  localStorage.clear();
  data.submit.mockReset().mockResolvedValue({});
  data.saved = false;
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("ignora la marca sin dueño y solo reintenta una vez para la cuenta que falló", async () => {
  localStorage.setItem("wellness.exercise.pending.v1", JSON.stringify({ date: data.date }));
  localStorage.setItem("wellness.protocol.v1", JSON.stringify({ [data.date]: ["exercise"] }));
  data.submit.mockRejectedValueOnce(new Error("offline"));
  const a = open("A");
  tap("Empezar sesión guiada");
  advance(180);
  tap("Siguiente ejercicio");
  await act(async () => { tap("Terminar sesión"); });
  expect(data.submit).toHaveBeenCalledExactlyOnceWith("A", data.date, "exercise");
  expect(screen.getByText("Reintentar")).toBeTruthy();
  a.unmount();
  const b = open("B");
  tap("Empezar sesión guiada");
  expect(screen.getByRole("timer")).toBeTruthy();
  b.unmount();
  expect(data.submit).toHaveBeenCalledTimes(1);
  await act(async () => { open("A"); });
  expect(data.submit.mock.calls).toEqual([["A", data.date, "exercise"], ["A", data.date, "exercise"]]);
  cleanup();
  data.saved = true;
  open("A");
  expect(screen.queryByText("Empezar sesión guiada")).toBeNull();
  cleanup();
  data.saved = false;
  open("B");
  expect(screen.getByText("Retomar · ejercicio 1 de 2")).toBeTruthy();
  expect(data.submit).toHaveBeenCalledTimes(2);
});

it("no acredita una rutina omitida y permite volver a empezar", () => {
  open("A");
  tap("Empezar sesión guiada");
  tap("Saltar");
  tap("Terminar sesión");
  expect(screen.getByText("0 de 2")).toBeTruthy();
  expect(screen.getByText("Pendiente")).toBeTruthy();
  expect(data.submit).not.toHaveBeenCalled();
  expect(screen.queryByTestId("celebration")).toBeNull();
  tap("Intentar de nuevo");
  expect(screen.getByText("Empezar sesión guiada")).toBeTruthy();
});

it("al retomar solo suma tiempo activo y movimientos terminados", async () => {
  const view = open("A");
  tap("Empezar sesión guiada");
  advance(185);
  tap("Siguiente ejercicio");
  advance(12);
  fireEvent.click(view.container.querySelector(".ex-session-exit")!);
  view.unmount();
  advance(600);
  open("A");
  tap("Retomar · ejercicio 2 de 2");
  tap("Continuar");
  advance(4);
  await act(async () => { tap("Terminar sesión"); });
  expect(screen.getByText("1 de 2")).toBeTruthy();
  expect(screen.getByText("3:16")).toBeTruthy();
  expect(screen.getByTestId("celebration")).toBeTruthy();
  expect(data.submit).toHaveBeenCalledExactlyOnceWith("A", data.date, "exercise");
});

it("al volver con mareo conserva el descanso y la entrada a Vita sin sugerir la sesión original", () => {
  localStorage.setItem("wellness.exercise.checkin.v1.A", JSON.stringify({
    day: 40, date: data.date, pain: 0, fatigue: false, dizziness: true,
  }));
  const view = open("A");
  expect(screen.getByText("Hoy descansas")).toBeTruthy();
  expect(screen.getByText("Descanso de ejercicio")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Descanso, hoy/ })).toBeTruthy();
  expect(screen.queryByText("Pregúntale a Vita")).toBeNull();
  expect(document.querySelector(".ex-vita")).toBeNull();
  expect(data.say).toHaveBeenLastCalledWith(expect.objectContaining({
    id: "exercise.rest", source: "exercise", text: "Hoy toca descansar.",
  }));
  expect(screen.queryByText("Sesión suave")).toBeNull();
  expect(screen.queryByText("Empezar sesión guiada")).toBeNull();
  view.unmount();
  expect(data.dismiss).toHaveBeenCalled();
  open("B");
  expect(screen.getByText("Empezar sesión guiada")).toBeTruthy();
  expect(screen.queryByText("Hoy descansas")).toBeNull();
  expect(data.say).toHaveBeenLastCalledWith(expect.objectContaining({
    source: "exercise", id: expect.stringMatching(/^exercise\.(pending|gentle)$/),
  }));
});

it("abre la sesión de Vita en pausa solo si coincide la receta del Motor", () => {
  const request = { owner: "A", day: 40, date: data.date, fingerprint: JSON.stringify([["walk", 3, null], ["walk", 3, null]]) };
  setVitaWorkout({ ...request, fingerprint: "sesión anterior" });
  open("A");
  expect(screen.queryByRole("timer")).toBeNull();
  act(() => setVitaWorkout(request));
  expect(screen.getByText("Continuar")).toBeTruthy();
  const before = screen.getByRole("timer").textContent;
  advance(12);
  expect(screen.getByRole("timer").textContent).toBe(before);
  expect(data.submit).not.toHaveBeenCalled();
});
