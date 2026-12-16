import type { ChangeEvent, ComponentProps, ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeSymptomsReport } from "../HomeSymptomsReport";
import { SymptomMonth } from "../SymptomInsights";
import {
  addSymptom,
  customSymptoms,
  reportSymptoms,
  symptomListProblem,
  toggleSymptomIn,
} from "../home-symptoms";
import { sanitizeEffectInsights, type EffectInsights } from "../../../../utils/medicationInsightsApi";
import { VisibleControls } from "../../vita/visible";

const state = vi.hoisted(() => ({ report: vi.fn(), ids: 0, lang: "es" }));
const EN: Record<string, string> = { "Dolor de cabeza": "Headache", Fatiga: "Fatigue", Mareo: "Dizziness" };

vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replace(`{${name}}`, value),
      state.lang === "en" ? EN[key] ?? key : key);
  return { useI18n: () => ({ t, lang: state.lang }), useT: () => t };
});
vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({ showToast: vi.fn() }) }));
vi.mock("../../../../utils/authApi", () => ({ getAccessToken: () => "token" }));
vi.mock("../../../../utils/sessionIdentity", () => ({ sessionUserId: () => "owner-1" }));
vi.mock("../../../../utils/medicationMonitoringApi", () => ({ reportMyEffect: state.report }));
vi.mock("../../../../utils/medicationsApi", () => ({ createMedicationRequestId: () => `req-${++state.ids}` }));
vi.mock("@ionic/react", () => {
  type Field = { label?: string; value?: string; disabled?: boolean; onIonInput?: (event: { detail: { value: string } }) => void };
  return {
    IonIcon: () => null,
    IonSpinner: () => null,
    IonSkeletonText: () => null,
    IonInput: ({ label, value, disabled, onIonInput }: Field) =>
      <input type="text" aria-label={label} value={value ?? ""} disabled={disabled}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onIonInput?.({ detail: { value: event.target.value } })} />,
    IonTextarea: () => null,
    IonSelect: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    IonSelectOption: () => null,
    IonButton: ({ children, type, ...rest }: ComponentProps<"button"> & { fill?: string; expand?: string; size?: string }) => {
      const { fill: _fill, expand: _expand, size: _size, ...native } = rest;
      return <button type={type ?? "button"} {...native}>{children}</button>;
    },
  };
});

const mount = (known?: string[]) => render(
  <HomeSymptomsReport owner="owner-1" treatments={[]} known={known} onSaved={() => Promise.resolve()} onClose={vi.fn()} />,
);
const chip = (name: string) => screen.getByRole("button", { name });
const field = () => screen.getByLabelText("Síntoma") as HTMLInputElement;
const send = () => act(async () => { fireEvent.click(screen.getByRole("button", { name: "Enviar reporte" })); });

beforeEach(() => {
  state.report.mockReset().mockResolvedValue({});
  state.ids = 0;
  state.lang = "es";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementFromPoint");
});

describe("varios síntomas en un reporte (AWA-246)", () => {
  it("envía los atajos, los agregados y lo que quedó escrito; `symptom` los une", async () => {
    mount();
    fireEvent.click(chip("Fatiga"));
    fireEvent.click(chip("Mareo"));
    fireEvent.change(field(), { target: { value: "  Dolor   de espalda " } });
    fireEvent.click(chip("Agregar otro síntoma"));
    expect(field().value).toBe("");
    expect(chip("Dolor de espalda").getAttribute("aria-pressed")).toBe("true");
    // Escrito igual que un atajo: cuenta como el atajo, sin duplicarlo.
    fireEvent.change(field(), { target: { value: "fatiga" } });
    fireEvent.click(chip("Agregar otro síntoma"));
    fireEvent.change(field(), { target: { value: "Picazón" } });
    await send();
    expect(state.report).toHaveBeenCalledWith("owner-1", expect.objectContaining({
      symptoms: ["Fatiga", "Mareo", "Dolor de espalda", "Picazón"],
      symptom: "Fatiga, Mareo, Dolor de espalda, Picazón",
    }));
    expect(screen.getByText("Fatiga, Mareo, Dolor de espalda, Picazón")).toBeTruthy();
    // El separador va unido a la intensidad y pegado al último síntoma: nunca queda solo al partir la línea.
    const summary = screen.getByText("Fatiga, Mareo, Dolor de espalda, Picazón").parentElement!;
    expect(summary.textContent).toBe("Fatiga, Mareo, Dolor de espalda, Picazón · Leve");
    expect(summary.querySelector(".hs-done-severity")?.textContent).toBe("· Leve");
  });

  it("ofrece los síntomas propios ya usados, sin repetir los atajos en ningún idioma", async () => {
    mount(["Picazón", "Headache", "fatiga", "picazón", "Visión borrosa"]);
    expect(screen.getByRole("group", { name: "Tus síntomas" }).textContent).toBe("PicazónVisión borrosa");
    fireEvent.click(chip("Visión borrosa"));
    await send();
    expect(state.report).toHaveBeenCalledWith("owner-1", expect.objectContaining({
      symptoms: ["Visión borrosa"], symptom: "Visión borrosa",
    }));
  });

  it("no deja pasar más de 10 síntomas ni una lista de más de 200 caracteres", async () => {
    const known = Array.from({ length: 6 }, (_, index) => `Síntoma propio ${index + 1}`);
    mount(known);
    for (const name of ["Dolor de cabeza", "Fatiga", "Mareo", "Náuseas", "Hambre", "Insomnio", ...known.slice(0, 4)])
      fireEvent.click(chip(name));
    fireEvent.click(chip("Síntoma propio 5"));
    expect(screen.getByRole("alert").textContent).toBe("Puedes enviar hasta 10 síntomas por reporte.");
    expect(chip("Síntoma propio 5").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip("Hambre"));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(field(), { target: { value: "x".repeat(100) } });
    await send();
    expect(screen.getByRole("alert").textContent).toBe("Tu selección es muy larga. Quita algún síntoma o acórtalo.");
    expect(state.report).not.toHaveBeenCalled();
  });

  it("Vita pulsa los atajos pero no ve ni pulsa los síntomas propios", () => {
    mount(["Picazón privada"]);
    const rows: Element[] = [];
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      let row = rows.indexOf(this);
      if (row < 0) row = rows.push(this) - 1;
      return new DOMRect(0, row * 4, 80, 4);
    });
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true, value: (_x: number, y: number) => rows[Math.floor(y / 4)] ?? null,
    });
    const controls = new VisibleControls(() => ({ screen: "wellness-symptoms", owner: "qa" }));
    const nodes = [];
    let result = controls.observe();
    nodes.push(...result.nodes);
    while (result.next !== undefined) {
      result = controls.observe(result.next);
      nodes.push(...result.nodes);
    }
    expect(JSON.stringify(nodes)).not.toContain("Picazón");
    expect(nodes.find((node) => node.name === "Fatiga")).toMatchObject({ risk: "free" });
    expect(nodes.find((node) => node.name === "Enviar reporte")).toMatchObject({ risk: "confirm" });
    expect(nodes.some((node) => node.name === "Agregar otro síntoma")).toBe(false);
  });
});

describe("reglas de la lista (AWA-246)", () => {
  it("compara sin mayúsculas y respeta el contrato", () => {
    expect(toggleSymptomIn(["Fatiga"], "fatiga")).toEqual([]);
    expect(addSymptom(["Fatiga"], " FATIGA ")).toEqual(["Fatiga"]);
    expect(symptomListProblem([])).toBe("missing");
    expect(symptomListProblem(Array.from({ length: 11 }, (_, i) => `s${i}`))).toBe("too-many");
    expect(symptomListProblem(["a".repeat(101)])).toBe("too-long");
    expect(symptomListProblem(["a".repeat(100), "b".repeat(99)])).toBe("too-long");
    expect(symptomListProblem(["a".repeat(100), "b".repeat(98)])).toBeNull();
    expect(customSymptoms(["Mareo", "Dizziness", "Tos", "tos"], ["Mareo", "Dizziness"])).toEqual(["Tos"]);
    expect(reportSymptoms({ symptom: "Tos" })).toBe("Tos");
    expect(reportSymptoms({ symptom: "Tos, Fiebre", symptoms: ["Tos", "Fiebre"] })).toBe("Tos, Fiebre");
  });
});

describe("resumen del mes (AWA-246)", () => {
  const base = {
    today: "2026-12-16", total: 3, last30Days: 3, open: 3, followUp: 0, resolved: 0, lastReportAt: null, daysSinceLast: 1,
    trend: null, last14Days: 3, previous14Days: 0, severityLast30Days: { mild: 3, moderate: 0, severe: 0 },
    topSymptoms: [], weeks: [], treatments: [], truncated: false,
    recent: [{ id: "r1", symptom: "Tos, Fiebre", symptoms: ["Tos", "Fiebre"], severity: "mild", status: "open",
      occurredAt: "2026-12-15T10:00:00Z", treatmentName: null, followUps: 0, teamNote: null, teamNoteAt: null }],
  } as EffectInsights;
  const month = { from: "2026-12-01", reports: 4, days: 3, severe: 1, topSymptoms: ["Tos", "Fiebre"], previousReports: 2 };

  it("descarta los campos nuevos mal formados sin perder el resumen", () => {
    expect(sanitizeEffectInsights({ ...base, month, knownSymptoms: ["Tos"] })).toMatchObject({ month, knownSymptoms: ["Tos"] });
    const broken = sanitizeEffectInsights({ ...base, month: { ...month, from: "diciembre" },
      knownSymptoms: [1] as unknown as string[] });
    expect(broken.month).toBeUndefined();
    expect(broken.knownSymptoms).toBeUndefined();
    expect(broken.total).toBe(3);
    const old = sanitizeEffectInsights(base);
    expect("month" in old).toBe(false);
    expect(old.recent[0].symptoms).toEqual(["Tos", "Fiebre"]);
  });

  it("muestra reportes, días, intensos, lo más frecuente y la comparación", () => {
    const { container, rerender } = render(<SymptomMonth month={month} />);
    expect(container.textContent).toContain("4 reportes · 3 días con síntomas · 1 intenso");
    expect(container.textContent).toContain("Lo más frecuente: Tos, Fiebre");
    expect(container.textContent).toContain("Más que el mes pasado a esta altura");
    rerender(<SymptomMonth month={{ ...month, reports: 0 }} />);
    expect(container.textContent).toBe("");
    rerender(<SymptomMonth />);
    expect(container.textContent).toBe("");
  });
});
