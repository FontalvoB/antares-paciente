import english from "../../../i18n/en.json";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as protocol from "../protocol/credit-vitals";
import { WellnessVitals } from "../vitals/WellnessVitals";
import { loadVitals, saveVital, VITAL_METRICS } from "../vitals/vitals-store";

const navigate = vi.hoisted(() => vi.fn());
// KAN-167: el orbe de Vita tiene sus propias pruebas (vita-entry.test.tsx).
vi.mock("../vita", () => ({ VitaEntry: () => null }));
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ user: { id: "patient" }, navigate, vitalsReturnTo: "protocol" }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
const locale = vi.hoisted(() => ({ lang: "es" }));
// La hoja real tiene sus propias pruebas; aquí importa que solo exista abierta.
vi.mock("../../../components/shell/PatientSheet", () => ({
  PatientSheet: ({ children, heading, isOpen }: { children: ReactNode; heading: string; isOpen: boolean }) =>
    isOpen ? <div role="dialog" aria-label={heading}>{children}</div> : null,
}));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: locale.lang,
    t: (text: string, variables: Record<string, string> = {}) =>
      Object.entries(variables).reduce((message, [key, value]) => message.replace("{" + key + "}", value), (locale.lang === "en" ? (english as Record<string, string>)[text] ?? text : text)),
  }),
}));
vi.mock("@ionic/react", () => ({
  IonNote: ({ children }: { children: ReactNode }) => <span role="note">{children}</span>,
  IonBadge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonIcon: () => null,
  IonSkeletonText: () => null,
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonButton: ({ children, onClick, type = "button", disabled, ...props }: ComponentProps<"button">) =>
    <button aria-label={props["aria-label"]} aria-pressed={props["aria-pressed"]} {...{ onClick, type, disabled }}>
      {children}
    </button>,
  IonInput: ({ label, "aria-label": name, value, onIonInput, className, errorText, inputmode }: {
    label?: string; "aria-label"?: string; inputmode?: "numeric" | "decimal"; value: string; className?: string; errorText?: string;
    onIonInput: (event: { detail: { value: string }; target: { value: string } }) => void;
  }) => (
    <>
      <label>{label ?? name}<input value={value} inputMode={inputmode} onChange={(event) =>
        onIonInput({ detail: { value: event.currentTarget.value }, target: event.currentTarget })} /></label>
      {className?.includes("ion-invalid") && errorText && <div role="alert">{errorText}</div>}
    </>
  ),
  IonSelect: ({ children, label, "aria-label": name, value, onIonChange }: {
    children: ReactNode; label: string; "aria-label"?: string; value: string;
    onIonChange: (event: { detail: { value: string } }) => void;
  }) => (
    <label>{name ?? label}<select value={value} onChange={(event) =>
      onIonChange({ detail: { value: event.currentTarget.value } })}>{children}</select></label>
  ),
  IonSelectOption: ({ children, value }: ComponentProps<"option">) => <option value={value}>{children}</option>,
  IonSegment: ({ children, onIonChange }: {
    children: ReactNode;
    onIonChange: (event: { detail: { value: string } }) => void;
  }) => (
    <div onClick={(event) => {
      if (event.target instanceof HTMLButtonElement) {
        onIonChange({ detail: { value: event.target.value } });
      }
    }}>{children}</div>
  ),
  IonSegmentButton: ({ children, value }: ComponentProps<"button">) => <button value={value}>{children}</button>,
}));

beforeEach(() => {
  locale.lang = "es";
  localStorage.clear();
  navigate.mockClear();
});
afterEach(cleanup);

const tab = (name: string) => screen.getByRole("tab", { name });
/** El valor y su unidad tienen tamaños distintos dentro de la misma lectura. */
const reading = (text: string) => (_: string, node: Element | null) => node?.tagName === "STRONG" && node.textContent === text;
const history = () => within(screen.getByRole("region", { name: "Historial" }));

function dayAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

describe("WellnessVitals", () => {
  it("el resumen muestra la última lectura con su fecha, respeta pasos en cero y solo llama hoy a lo de hoy", async () => {
    await saveVital("patient", "steps", 0, "manual");
    await saveVital("patient", "heartRate", 71, "manual", dayAgo(1));
    render(<WellnessVitals />);
    expect(screen.queryByText("Mediciones de hoy")).toBeNull();
    const summary = within(screen.getByRole("group", { name: "Últimas mediciones" }));
    expect(summary.getByRole("button", { name: "Pasos: 0 pasos, Hoy" })).toBeTruthy();
    // Una lectura de ayer se ve, pero nunca sin decir que es de ayer.
    const heart = summary.getByRole("button", { name: "Frecuencia cardíaca: 71 lpm, Ayer" });
    expect(within(heart).getByText("Ayer")).toBeTruthy();
    expect(summary.getByRole("button", { name: "Sueño: Sin registros" })).toBeTruthy();
    expect(summary.getAllByText("Hoy")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Ver mediciones" }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Mediciones" }));
  });
  it("el resumen dice «Mediciones de hoy» si todo lo que muestra es de hoy", async () => {
    await saveVital("patient", "heartRate", 71, "manual");
    // La temperatura de ayer no sale en el resumen: no cambia su título.
    await saveVital("patient", "temperature", 36.5, "manual", dayAgo(1));
    render(<WellnessVitals />);
    expect(screen.getByRole("heading", { name: "Mediciones de hoy" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Mediciones de hoy" })).toBeTruthy();
  });
  it("cada acceso abre la pestaña de su medición", () => {
    render(<WellnessVitals />);
    expect(tab("Frecuencia cardíaca").getAttribute("aria-selected")).toBe("true");
    for (const name of ["Saturación de oxígeno (SpO₂)", "Presión arterial", "Sueño", "Pasos"]) {
      fireEvent.click(screen.getByRole("button", { name: name + ": Sin registros" }));
      expect(tab(name).getAttribute("aria-selected")).toBe("true");
    }
  });
  it("recorre las pestañas con el teclado", () => {
    render(<WellnessVitals />);
    fireEvent.keyDown(tab("Frecuencia cardíaca"), { key: "End" });
    expect(tab("Glucosa").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("Glucosa"));
    fireEvent.keyDown(tab("Glucosa"), { key: "ArrowLeft" });
    expect(tab("Temperatura").getAttribute("aria-selected")).toBe("true");
  });
  it.each([["es", "Tus registros son informativos y no reemplazan la orientación de un profesional de la salud. Consúltalo ante cualquier duda."], ["en", "Your records are informational and do not replace a health professional's guidance. Check with one if you have any doubt."]] as const)(
    "muestra el aviso permanente en %s",
    (lang, expected) => {
    locale.lang = lang;
    render(<WellnessVitals />);
      expect(screen.getByRole("note").textContent).toBe(expected);
    },
  );
  it("ofrece siete mediciones y el aviso permanente; el volver es el común", () => {
    render(<WellnessVitals />);
    const metrics = within(screen.getByRole("tablist", { name: "Mediciones" }));
    expect(metrics.getAllByRole("tab")).toHaveLength(7);
    for (const metric of Object.values(VITAL_METRICS).filter(({ label }) => label !== "Peso"))
      expect(metrics.getByRole("tab", { name: metric.label })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("orientación de un profesional de la salud");
    expect(history().getByText("Aún no hay registros")).toBeTruthy();
    expect(history().getByRole("button", { name: "Registrar" })).toBeTruthy();
    expect(history().queryByRole("img")).toBeNull();
    expect(history().queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Volver al protocolo" })).toBeNull();
  });

  it("el peso ya no es un tab: es un enlace a Salud (AWA-217)", () => {
    render(<WellnessVitals />);
    expect(screen.queryByRole("tab", { name: "Peso" })).toBeNull();
    const link = screen.getByRole("button", { name: "Peso: está en Salud" });
    expect(link.closest("[role=tablist]")).toBeNull();
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith("wellness-health");
  });

  it("permite reintentar el paso tras cambiar de unidad sin duplicar la medición", async () => {
    const credit = vi.spyOn(protocol, "creditVitals").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(10);
    try {
      render(<WellnessVitals />);
      fireEvent.click(tab("Temperatura"));
      fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
      fireEvent.change(screen.getByLabelText("Temperatura (°C)"), { target: { value: "36,6" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
      const retry = await screen.findByRole("button", { name: "Reintentar el paso de Vitales" });
      const saved = loadVitals("patient");
      fireEvent.change(history().getByLabelText("Unidad de visualización"), { target: { value: "°F" } });
      fireEvent.click(retry);
      expect(await screen.findByText("+10 puntos")).toBeTruthy();
      expect(credit).toHaveBeenCalledTimes(2);
      expect(loadVitals("patient")).toEqual(saved);
    } finally {
      credit.mockRestore();
    }
  });

  it("valida y guarda presión con ambos valores y su procedencia", async () => {
    render(<WellnessVitals />);
    fireEvent.click(tab("Presión arterial"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    const save = screen.getByRole("button", { name: "Guardar medición" });
    fireEvent.click(save);
    expect(screen.getByRole("alert").textContent).toMatch(/sistólica debe ser mayor/);
    fireEvent.change(screen.getByLabelText("Sistólica (mmHg)"), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText("Diastólica (mmHg)"), { target: { value: "80" } });
    fireEvent.change(screen.getByLabelText("Origen de la medición"), { target: { value: "watch" } });
    fireEvent.click(save);
    expect(await history().findByText(reading("120/80 mmHg"))).toBeTruthy();
    expect(history().getByText("Reloj")).toBeTruthy();
    expect(history().getByRole("img", { name: /Mínimo 80, máximo 120 mmHg/ })).toBeTruthy();
    expect(history().getByText("Sistólica")).toBeTruthy();
    expect(history().getByText("Diastólica")).toBeTruthy();
  });

  it("muestra cambios del día y no interpreta una tendencia local", async () => {
    await saveVital("patient", "heartRate", 70, "apple", dayAgo(20));
    await saveVital("patient", "heartRate", 80, "watch", dayAgo(5));
    await saveVital("patient", "heartRate", 82, "apple", dayAgo(0));
    render(<WellnessVitals />);
    // Abre en el primer período con tres días de datos; aun así, sin clasificar.
    expect(history().getByText("Tendencia no disponible.")).toBeTruthy();
    fireEvent.click(history().getByRole("button", { name: "7 días" }));
    expect(history().getByText("Faltan datos para mostrar una tendencia.")).toBeTruthy();
    fireEvent.click(history().getByRole("button", { name: "Registrar" }));
    fireEvent.change(screen.getByLabelText("Frecuencia cardíaca (lpm)"), { target: { value: "81" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    expect(await history().findByText("Cambios del día")).toBeTruthy();
    expect(history().getByText(reading("82 lpm"))).toBeTruthy();
    expect(history().getByText(reading("81 lpm"))).toBeTruthy();
    expect(history().getByText("Manual")).toBeTruthy();
    expect(history().getByText("Apple Salud")).toBeTruthy();
    expect(history().getByText("Faltan datos para mostrar una tendencia.")).toBeTruthy();
    // La explicación completa está a un toque, con y sin datos suficientes.
    const disclaimer = () => history().getByText("La gráfica muestra tus registros. No es un diagnóstico ni una alerta médica.");
    expect(disclaimer().hidden).toBe(true);
    fireEvent.click(history().getByRole("button", { name: "Qué muestra la gráfica" }));
    expect(disclaimer().hidden).toBe(false);
    fireEvent.click(history().getByRole("button", { name: "30 días" }));
    expect(history().getByText("Tendencia no disponible.")).toBeTruthy();
  });

  it("cambia la presentación de la temperatura sin reescribir valores", async () => {
    await saveVital("patient", "temperature", 37, "manual");
    const baseline = loadVitals("patient");
    render(<WellnessVitals />);
    fireEvent.click(tab("Temperatura"));
    fireEvent.change(history().getByLabelText("Unidad de visualización"), { target: { value: "°F" } });
    expect(history().getByText(reading("98,6 °F"))).toBeTruthy();
    // Se guarda en °C aunque se muestre en °F, y la hoja lo dice.
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    expect(screen.getByLabelText("Temperatura (°C)")).toBeTruthy();
    expect(screen.getByText("Anótala en °C.")).toBeTruthy();
    expect(loadVitals("patient")).toEqual(baseline);
  });

  it("registra la frecuencia en una hoja con teclado numérico y conserva lo escrito al cerrarla", async () => {
    const view = render(<WellnessVitals />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    const field = () => screen.getByLabelText("Frecuencia cardíaca (lpm)") as HTMLInputElement;
    expect(field().inputMode).toBe("numeric");
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    expect(screen.getByRole("alert").textContent).toBe("Revisa el valor y la unidad de la medición.");
    expect(loadVitals("patient")).toEqual({});
    // Solo cifras: un teclado externo o el dictado también pasan por aquí.
    fireEvent.change(field(), { target: { value: "6x8" } });
    expect(field().value).toBe("68");
    fireEvent.change(screen.getByLabelText("Origen de la medición"), { target: { value: "watch" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    expect(await screen.findByText("Medición guardada en este dispositivo.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(history().getByText(reading("68 lpm"))).toBeTruthy();
    expect(history().getByText("Reloj")).toBeTruthy();
    view.unmount();
  });

  it.each([
    ["Saturación de oxígeno (SpO₂)", "%", "97,5", "decimal"], ["Pasos", "pasos", "7420", "numeric"],
    ["Sueño", "h", "7,25", "decimal"], ["Temperatura", "°C", "36,4", "decimal"], ["Glucosa", "mg/dL", "92", "decimal"],
  ])("%s usa la hoja común con su teclado y su unidad", async (name, unit, value, inputMode) => {
    render(<WellnessVitals />);
    fireEvent.click(tab(name));
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    const field = screen.getByLabelText(`${name} (${unit})`) as HTMLInputElement;
    expect(field.inputMode).toBe(inputMode);
    // Un negativo no se convierte en positivo al limpiar lo escrito.
    fireEvent.change(field, { target: { value: "-400" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    expect(screen.getByRole("alert").textContent).toBe("Revisa el valor y la unidad de la medición.");
    fireEvent.change(field, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    const shown = value.length > 3 && !value.includes(",") ? Number(value).toLocaleString("es-CO") : value;
    expect(await history().findByText(reading(`${shown} ${unit}`))).toBeTruthy();
  });

  it("pasos y sueño muestran un total por día sin sumar sus revisiones", async () => {
    await saveVital("patient", "steps", 3000, "apple", new Date(Date.now() - 1000));
    await saveVital("patient", "steps", 5000, "apple");
    const { container } = render(<WellnessVitals />);
    fireEvent.click(tab("Pasos"));
    expect(container.querySelectorAll(".wv-tc-bar")).toHaveLength(1);
    expect(screen.getByText(/^5\.000 pasos\./)).toBeTruthy();
    expect(history().getByText(reading("3.000 pasos"))).toBeTruthy();
  });

  it("los registros recientes son pocos y Ver todos no oculta ninguno", async () => {
    for (const ago of [4, 3, 2, 1, 0]) await saveVital("patient", "heartRate", 70 + ago, "manual", dayAgo(ago));
    render(<WellnessVitals />);
    expect(history().getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(history().getByRole("button", { name: "Ver todos" }));
    const all = within(screen.getByRole("dialog", { name: "Frecuencia cardíaca" }));
    for (const ago of [0, 1, 2, 3, 4]) expect(all.getByText(reading(`${70 + ago} lpm`))).toBeTruthy();
  });

  it("90 días con muchas lecturas se resumen por semana sin perder ninguna", async () => {
    for (let ago = 0; ago < 14; ago++) await saveVital("patient", "heartRate", 60 + ago, "manual", dayAgo(ago));
    render(<WellnessVitals />);
    expect(history().queryByText("Mínimo y máximo por semana")).toBeNull();
    fireEvent.click(history().getByRole("button", { name: "90 días" }));
    expect(history().getByText("Mínimo y máximo por semana")).toBeTruthy();
    expect(history().getByRole("img").getAttribute("aria-label")).toMatch(/Mínimo 60, máximo 73 lpm/);
    // Recorrerla da cada registro exacto, no el resumen.
    const chart = screen.getByRole("group", { name: "Recorre la gráfica con las flechas" });
    for (const value of [61, 62, 63, 64]) {
      fireEvent.keyDown(chart, { key: "ArrowLeft" });
      expect(screen.getByText(new RegExp(`^${value} lpm\\.`))).toBeTruthy();
    }
  });

  it("guardar no cambia el período que la persona está viendo", async () => {
    await saveVital("patient", "heartRate", 66, "manual", dayAgo(5));
    await saveVital("patient", "heartRate", 67, "manual", dayAgo(6));
    await saveVital("patient", "heartRate", 70, "manual", dayAgo(20));
    render(<WellnessVitals />);
    expect(history().getByText("Tendencia no disponible.")).toBeTruthy(); // 30 días: 3 lecturas
    const range = () => history().getByRole("img").getAttribute("aria-label");
    expect(range()).toMatch(/Mínimo 66, máximo 70/);
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    fireEvent.change(screen.getByLabelText("Frecuencia cardíaca (lpm)"), { target: { value: "68" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar medición" }));
    await screen.findByText("Medición guardada en este dispositivo.");
    expect(range()).toMatch(/Mínimo 66, máximo 70/);
  });
});
