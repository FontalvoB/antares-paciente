import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MetricsHistoryDto } from "../../../../services/program/types";
import type { DailyCheckin } from "../../checkin/close-day";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { takeCloseDayFocus } from "../../checkin/close-day-focus";
import { HomeWeightPage, HomeWeightView } from "../HomeWeightPage";
import { buildHomeBodyWeight, useHomeBodyWeight } from "../useHomeBodyWeight";

const app = vi.hoisted(() => ({ navigate: vi.fn(), admin: false }));
vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ navigate: app.navigate, user: {} }) }));
vi.mock("../../../../hooks/useCanRecordWeight", () => ({ useCanRecordWeight: () => app.admin }));
vi.mock("../../calendar/useMotorDay", () => ({ useMotorDay: () => ({ kind: "unlinked" }) }));
vi.mock("../../calendar/motor-plan-api", () => ({ motorPlanUserId: () => "patient-1" }));
vi.mock("../useHomeBodyWeight", async (original) => ({
  ...(await original<object>()),
  useHomeBodyWeight: vi.fn(),
}));
vi.mock("../../../../components/avatar/WeightRecordModal", () => ({
  WeightRecordModal: () => <div role="dialog" aria-label="Registro clínico de peso" />,
}));

vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonButton: ({ children, className, disabled, onClick }: ComponentProps<"button">) =>
    <button type="button" {...{ className, disabled, onClick }}>{children}</button>,
}));

const clinical = (points: Array<[string, number]>, heightCm: number | null = 174, target: { lo: number | null; hi: number | null } | null = null) =>
  ({ heightCm, metrics: [{ code: "weight", target, points: points.map(([date, value]) => ({ date, value })) }] }) as unknown as MetricsHistoryDto;
const closeDay = (entries: Array<[string, number]>) =>
  Object.fromEntries(entries.map(([date, weightKg]) => [date, { weightKg } as DailyCheckin]));
const reload = vi.fn();
const weightOf = (opts: {
  history?: MetricsHistoryDto; local?: Record<string, DailyCheckin>; canRecordToday?: boolean; loading?: boolean; failed?: boolean;
}) => ({
  ...buildHomeBodyWeight({ kind: "unlinked" }, opts.history, opts.local ?? {}, opts.canRecordToday ?? true, opts.loading, opts.failed),
  reload,
});

// Sin animaciones: evitan AbortError de WAAPI en happy-dom al desmontar la vista.
const renderPage = () => render(
  <MotionConfig skipAnimations><QueryClientProvider client={new QueryClient()}><HomeWeightPage /></QueryClientProvider></MotionConfig>,
);

const onRecord = vi.fn();
const mount = (weight: ReturnType<typeof weightOf>, admin = false, saved = false) => {
  const { container } = render(
    <MotionConfig skipAnimations><HomeWeightView weight={weight} admin={admin} onRecord={onRecord} saved={saved} /></MotionConfig>,
  );
  return within(container);
};

let online = true;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 11, 10, 0));
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  onRecord.mockClear();
  reload.mockClear();
  app.navigate.mockClear();
  app.admin = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("HomeWeightPage", () => {
  it("es una vista completa: título h1 con foco, sin diálogo ni botón Cerrar", () => {
    const view = mount(weightOf({}));
    const title = view.getByRole("heading", { level: 1, name: "Salud" });
    expect(document.activeElement).toBe(title);
    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.queryByRole("button", { name: "Cerrar" })).toBeNull();
  });

  it("paciente: «Registrar peso de hoy» lleva al cierre del día con el foco en el peso", () => {
    vi.mocked(useHomeBodyWeight).mockReturnValue(weightOf({}));
    renderPage();
    fireEvent.click(screen.getByText("Registrar peso de hoy"));
    expect(takeCloseDayFocus()).toBe("weight");
    expect(app.navigate).toHaveBeenCalledWith("wellness-checkin");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Admin: «Registrar peso» abre el registro clínico sin salir de la vista", () => {
    app.admin = true;
    vi.mocked(useHomeBodyWeight).mockReturnValue(weightOf({ canRecordToday: false }));
    renderPage();
    fireEvent.click(screen.getByText("Registrar peso"));
    expect(screen.getByRole("dialog", { name: "Registro clínico de peso" })).toBeTruthy();
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("carga con un esqueleto con forma de héroe sin bloquear el registro", () => {
    const sheet = mount(weightOf({ loading: true }));
    expect(sheet.getByRole("status", { name: "Cargando…" })).toBeTruthy();
    expect((sheet.getByText("Registrar peso de hoy") as HTMLButtonElement).disabled).toBe(false);
    expect(sheet.queryByText("Aún no hay registros de peso.")).toBeNull();
  });

  it("sin registros invita con calma y envía al cierre", () => {
    const sheet = mount(weightOf({}));
    expect(sheet.getByRole("heading", { name: "Aún no hay registros de peso." })).toBeTruthy();
    expect(sheet.queryByText("Se guarda en tu cierre del día.")).toBeNull();
    fireEvent.click(sheet.getByText("Registrar peso de hoy"));
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("muestra el dato de hoy como héroe, la evolución neutra y el IMC con contexto", () => {
    const sheet = mount(weightOf({
      history: clinical([["2026-11-20", 83.4], ["2026-12-03", 83]]),
      local: closeDay([["2026-12-11", 82.4]]),
    }));
    // Cifra protagonista: entero y decimal separados a la vista, una sola lectura para el lector.
    expect(sheet.getByText("82,4 kg").className).toBe("hm2-wt-sr");
    expect(sheet.getByText(",4").closest(".hm2-wt-num")?.textContent).toBe("82,4");
    expect(sheet.getByText("Hoy · Cierre del día")).toBeTruthy();
    expect(sheet.getByText("Registrado hoy")).toBeTruthy();
    // Delta sin signo visible ni color de juicio; el lector recibe el signo.
    expect(sheet.getByText("0,6 kg desde el 3 de dic").getAttribute("aria-hidden")).toBe("true");
    expect(sheet.getByText("-0,6 kg desde el 3 de dic").className).toBe("hm2-wt-sr");
    expect(sheet.getByRole("region", { name: "Tus últimos registros" })).toBeTruthy();
    expect(sheet.getByText("Tendencia de 3 registros: de 83,4 a 82,4 kg.")).toBeTruthy();
    expect(sheet.getByText("27,2")).toBeTruthy();
    expect(sheet.getByText("Sobrepeso · OMS")).toBeTruthy();
    expect(sheet.getByText("Referencia de la OMS, no un diagnóstico.")).toBeTruthy();
    expect(sheet.getByText("Talla 1,74 m")).toBeTruthy();
  });

  it("dato clínico sin talla: atribuye el origen y no muestra IMC ni avisos de talla", () => {
    const sheet = mount(weightOf({ history: clinical([["2026-12-10", 70]], null) }));
    expect(sheet.getByText("Ayer · Registrado por tu equipo de salud")).toBeTruthy();
    expect(sheet.queryByText("Registrado hoy")).toBeNull();
    expect(sheet.queryByRole("region", { name: "Tus últimos registros" })).toBeNull();
    expect(sheet.queryByText(/Falta tu talla/)).toBeNull();
    expect(sheet.queryByText(/OMS/)).toBeNull();
  });

  it("día cerrado: confirma el registro de hoy en lugar de un botón deshabilitado", () => {
    const sheet = mount(weightOf({ local: closeDay([["2026-12-11", 64]]), canRecordToday: false }));
    expect(sheet.queryByRole("button", { name: "Registrar peso de hoy" })).toBeNull();
    expect(sheet.getByText("Tu peso de hoy ya quedó en el cierre del día.").closest("[role=note]")).toBeTruthy();
  });

  it("día cerrado sin peso de hoy: nota neutra para el próximo cierre", () => {
    const sheet = mount(weightOf({ history: clinical([["2026-12-01", 64]]), canRecordToday: false }));
    expect(sheet.getByRole("note").textContent).toBe("Podrás registrar tu peso en tu próximo cierre del día.");
  });

  it("Admin registra con su propio flujo aunque el día esté cerrado", () => {
    const sheet = mount(weightOf({ canRecordToday: false }), true);
    fireEvent.click(sheet.getByText("Registrar peso"));
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(sheet.queryByText("Se guarda en tu cierre del día.")).toBeNull();
  });

  it("sin conexión avisa con calma y reacciona al volver la red", () => {
    online = false;
    const sheet = mount(weightOf({ history: clinical([["2026-12-01", 64]]) }));
    expect(sheet.getByRole("status").textContent).toBe("Sin conexión. Te mostramos lo último guardado.");
    online = true;
    act(() => { window.dispatchEvent(new Event("online")); });
    expect(sheet.queryByText(/Sin conexión/)).toBeNull();
  });

  it("sin conexión y sin datos no afirma que no haya registros", () => {
    online = false;
    const sheet = mount(weightOf({}));
    expect(sheet.getByRole("status").textContent).toContain("Cuando vuelvas a estar en línea verás tus registros.");
    expect(sheet.queryByText("Aún no hay registros de peso.")).toBeNull();
  });

  it("error de carga sin datos: explica, ofrece reintentar y deja registrar igual", () => {
    const sheet = mount(weightOf({ failed: true }));
    expect(sheet.getByRole("alert").textContent).toContain("No pudimos cargar tus registros de peso");
    expect(sheet.queryByText("Aún no hay registros de peso.")).toBeNull();
    fireEvent.click(sheet.getByText("Reintentar"));
    expect(reload).toHaveBeenCalledTimes(1);
    expect((sheet.getByText("Registrar peso de hoy") as HTMLButtonElement).disabled).toBe(false);
  });

  it("error de carga con cierres locales: muestra lo que hay y un aviso con reintento", () => {
    const sheet = mount(weightOf({ local: closeDay([["2026-12-10", 70]]), failed: true }));
    expect(sheet.getByText("70,0 kg")).toBeTruthy();
    expect(sheet.getByRole("status").textContent).toContain("No pudimos cargar los registros de tu equipo de salud.");
    fireEvent.click(sheet.getByText("Reintentar"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("rango objetivo del equipo: distancia, avance real en la ventana y línea en la tendencia", () => {
    const sheet = mount(weightOf({
      history: clinical([["2026-11-01", 74.6], ["2026-11-20", 73.2], ["2026-12-10", 71.6]], 168, { lo: 62, hi: 66 }),
    }));
    const goal = sheet.getByRole("region", { name: "Rango objetivo" });
    expect(goal.textContent).toContain("62–66 kg");
    expect(goal.textContent).toContain("5,6 kg");
    expect(within(goal).getByRole("img", { name: "3 kg más cerca desde el 1 de nov" })).toBeTruthy();
    expect(sheet.getByText("Rango objetivo · 66 kg")).toBeTruthy();
  });

  it("en libras: peso, delta, tendencia y meta en lb; el IMC sigue en kg/m²", () => {
    const { container } = render(
      <MotionConfig skipAnimations>
        <HomeWeightView weight={weightOf({
          history: clinical([["2026-11-20", 83.4], ["2026-12-03", 83]], 174, { lo: 62, hi: 66 }),
          local: closeDay([["2026-12-11", 82.4]]),
        })} admin={false} onRecord={onRecord} units={{ value: "lb", onChange: vi.fn() }} />
      </MotionConfig>,
    );
    const sheet = within(container);
    expect(sheet.getByText("181,7 lb").className).toBe("hm2-wt-sr");
    expect(sheet.getByText("1,3 lb desde el 3 de dic")).toBeTruthy();
    expect(sheet.getByText("Tendencia de 3 registros: de 183,9 a 181,7 lb.")).toBeTruthy();
    expect(sheet.getByRole("region", { name: "Rango objetivo" }).textContent).toContain("136,7–145,5 lb");
    expect(sheet.getByText("27,2")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\d kg(?!\/)/);
  });

  it("el selector de unidades de Salud guarda kg/lb para la cuenta", async () => {
    vi.mocked(useHomeBodyWeight).mockReturnValue(weightOf({ local: closeDay([["2026-12-11", 82.4]]) }));
    window.localStorage.clear();
    renderPage();
    const select = document.querySelector("ion-select")!;
    expect(select.getAttribute("label")).toBe("Peso y medidas");
    await act(async () => {
      select.dispatchEvent(new CustomEvent("ionChange", { detail: { value: "lb" }, bubbles: true }));
    });
    const saved = Object.keys(window.localStorage).find((key) => key.startsWith("wellness.vitals.units.v1."));
    expect(JSON.parse(window.localStorage.getItem(saved!)!).weight).toBe("lb");
    expect(screen.getByText("181,7 lb").className).toBe("hm2-wt-sr");
  });

  it("dentro del rango objetivo lo dice sin barra de avance", () => {
    const sheet = mount(weightOf({ history: clinical([["2026-12-01", 66], ["2026-12-10", 64]], 168, { lo: 62, hi: 66 }) }));
    expect(sheet.getByText("Estás dentro de tu rango objetivo.")).toBeTruthy();
    expect(sheet.queryByRole("img")).toBeNull();
    expect(sheet.queryByText(/Rango objetivo ·/)).toBeNull();
  });

  it("sin rango objetivo no inventa una meta", () => {
    const sheet = mount(weightOf({ history: clinical([["2026-12-01", 66], ["2026-12-10", 64]]) }));
    expect(sheet.queryByRole("region", { name: "Rango objetivo" })).toBeNull();
  });

  it("registro clínico recién guardado: confirma con un estado breve", () => {
    const sheet = mount(weightOf({ history: clinical([["2026-12-11", 64]]) }), true, true);
    expect(sheet.getByRole("status").textContent).toBe("Peso guardado.");
  });
});
