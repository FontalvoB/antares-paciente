import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "../../../i18n/I18nContext";
import { Stepper } from "../../../components/ia/Stepper";
import { SupplementRegisterForm, validateSupplement } from "../supplements/SupplementRegisterSheet";
import { VisibleControls } from "../vita/visible";

const create = vi.fn().mockResolvedValue({});
const saved = vi.fn();
vi.mock("../../../utils/medicationsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/medicationsApi")>()),
  createMyMedication: (...args: unknown[]) => create(...args),
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  // Campo nativo: el formulario se prueba sin el web component.
  IonInput: ({ label, value, onIonInput }: { label?: string; value?: string; onIonInput?: (e: { detail: { value: string } }) => void }) =>
    <input type="text" aria-label={label} value={value ?? ""} onChange={(e) => onIonInput?.({ detail: { value: e.target.value } })} />,
}));

const renderForm = () => render(
  <I18nProvider>
    <MotionConfig skipAnimations>
      <SupplementRegisterForm owner="u1" onSaved={saved}
        frame={({ body, footer, title }) => <main><h1>{title}</h1>{body}{footer}</main>} />
    </MotionConfig>
  </I18nProvider>,
);
const dose = () => screen.getByRole("spinbutton", { name: "Dosis" }) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByText(/^Guardar (suplemento|vitamina|medicamento)$/));
const minus = (label = "Dosis") =>
  document.querySelector(`ion-button[aria-label="Disminuir ${label}"]`) as HTMLIonButtonElement;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementFromPoint");
});

describe("Stepper editable (AWA-245)", () => {
  function Dose({ onValidity }: { onValidity?: (valid: boolean) => void }) {
    const [value, setValue] = useState(1);
    return <Stepper label="Dosis" value={value} min={0.5} max={1000} step={0.5} editable
      onChange={setValue} onValidityChange={onValidity} />;
  }

  it("acepta coma o punto y confirma solo números válidos", () => {
    const validity = vi.fn();
    render(<I18nProvider><Dose onValidity={validity} /></I18nProvider>);
    const spin = dose();
    expect(spin.className).toBe("ia-stepper-value");
    fireEvent.change(spin, { target: { value: "2,5" } });
    expect(spin.getAttribute("aria-valuenow")).toBe("2.5");
    fireEvent.change(spin, { target: { value: "3.25" } });
    expect(spin.getAttribute("aria-valuenow")).toBe("3.25");
    fireEvent.change(spin, { target: { value: "dos" } });
    // El texto a medio escribir nunca llega a aria-valuenow.
    expect(spin.getAttribute("aria-valuenow")).toBe("3.25");
    expect(spin.getAttribute("aria-invalid")).toBe("true");
    expect(validity).toHaveBeenLastCalledWith(false);
    fireEvent.change(spin, { target: { value: "0,1" } });
    expect(spin.getAttribute("aria-valuenow")).toBe("3.25");
    fireEvent.keyDown(spin, { key: "ArrowUp" });
    expect(spin.getAttribute("aria-valuenow")).toBe("3.75");
    expect(spin.getAttribute("aria-invalid")).toBeNull();
    expect(validity).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(spin, { key: "ArrowDown" });
    expect(spin.getAttribute("aria-valuenow")).toBe("3.25");
  });

  it("sin strictStepDown sigue bajando hasta el mínimo (p. ej. dolor 0–10)", () => {
    function Pain() {
      const [value, setValue] = useState(1);
      return <Stepper label="Dolor" value={value} min={0} max={10} onChange={setValue} />;
    }
    render(<I18nProvider><Pain /></I18nProvider>);
    const spin = screen.getByRole("spinbutton", { name: "Dolor" });
    expect(minus("Dolor").disabled).toBe(false);
    fireEvent.click(minus("Dolor"));
    expect(spin.getAttribute("aria-valuenow")).toBe("0");
    expect(minus("Dolor").disabled).toBe(true);
  });
});

describe("Registrar suplemento o medicamento (AWA-245)", () => {
  it("un atajo pone nombre, tipo y unidad, pero no la dosis", async () => {
    renderForm();
    fireEvent.click(screen.getByText("Vitamina D"));
    expect((screen.getByLabelText("Nombre de la vitamina") as HTMLInputElement).value).toBe("Vitamina D");
    expect(screen.getByRole("heading", { name: "Registrar vitamina" })).toBeTruthy();
    // Con nombre elegido los atajos se apartan.
    expect(screen.queryByText("Creatina")).toBeNull();
    expect(dose().getAttribute("aria-valuenow")).toBe("1");
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("vitamin"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({
      name: "Vitamina D", productType: "vitamin", unit: "UI", dosage: 1, medicationId: null,
    }));
  });

  it("registra un medicamento con la dosis escrita", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Medicamento" }));
    expect(screen.queryByText("Vitamina D")).toBeNull();
    fireEvent.change(screen.getByLabelText("Nombre del medicamento"), { target: { value: "Metformina" } });
    fireEvent.change(dose(), { target: { value: "850" } });
    fireEvent.click(screen.getByRole("radio", { name: "mg" }));
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("medication"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({
      name: "Metformina", productType: "medication", unit: "mg", dosage: 850,
    }));
  });

  it.each(["0", "0,00001", "200000"])("no guarda la dosis escrita %s", (typed) => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Creatina" } });
    fireEvent.change(dose(), { target: { value: typed } });
    save();
    expect(screen.getByRole("alert").textContent).toBe("Escribe una dosis mayor que 0 y de hasta 100000.");
    expect(create).not.toHaveBeenCalled();
  });

  it("guarda una dosis menor que 0,5 (0,25) y la muestra tal cual", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Melatonina" } });
    fireEvent.change(dose(), { target: { value: "0,25" } });
    fireEvent.blur(dose());
    expect(dose().getAttribute("aria-valuenow")).toBe("0.25");
    expect(dose().value).toMatch(/^0[.,]25$/);
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("supplement"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({ name: "Melatonina", dosage: 0.25 }));
  });

  it("− y ↓ nunca llevan la dosis a 0 ni la recortan a un mínimo diminuto", () => {
    renderForm();
    expect(dose().getAttribute("aria-valuenow")).toBe("1");
    fireEvent.click(minus());
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
    // Desde 0,5 con paso 0,5: − desactivado y ↓ no hace nada.
    expect(minus().disabled).toBe(true);
    fireEvent.click(minus());
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
    // Desde 0,25 tampoco.
    fireEvent.change(dose(), { target: { value: "0,25" } });
    expect(minus().disabled).toBe(true);
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.25");
    // Subir sigue funcionando y bajar vuelve por pasos completos.
    fireEvent.keyDown(dose(), { key: "ArrowUp" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.75");
    expect(minus().disabled).toBe(false);
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.25");
  });

  it("valida hasta 4 decimales", () => {
    expect(validateSupplement("Zinc", 1.23456, "08:00")).toBe("Usa como máximo 4 decimales en la dosis.");
    expect(validateSupplement("Zinc", 1.2345, "08:00")).toBeNull();
    expect(validateSupplement(" ", 1, "08:00", "medication")).toBe("Escribe el nombre del medicamento.");
  });
});

/** Cada control ocupa su propia fila de 4 px: el punto central lo devuelve a él. */
function layout() {
  const rows: Element[] = [];
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    let row = rows.indexOf(this);
    if (row < 0) row = rows.push(this) - 1;
    return new DOMRect(0, row * 4, 80, 4);
  });
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: (_x: number, y: number) => rows[Math.floor(y / 4)] ?? null,
  });
}

describe("Vita en el formulario (AWA-245)", () => {
  beforeEach(layout);

  const pilot = () => new VisibleControls(() => ({ screen: "wellness-supplements-new", owner: "qa" }));
  const pages = (controls: VisibleControls) => {
    const all = [];
    let result = controls.observe();
    all.push(...result.nodes.map((node) => ({ ...node, page: 0 })));
    for (let page = 1; result.next !== undefined && page < 6; page++) {
      result = controls.observe(result.next);
      all.push(...result.nodes.map((node) => ({ ...node, page })));
    }
    return all;
  };

  it("la dosis escrita sigue siendo el selector de Vita y nunca se transmite", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Creatina" } });
    const controls = pilot();
    const first = controls.observe();
    const spin = first.nodes.find((node) => node.role === "spinbutton");
    // Con el nombre puesto, la dosis está en la primera página.
    expect(spin).toMatchObject({ name: "Dosis", risk: "free" });
    expect(spin?.value).toBeUndefined();
    expect(JSON.stringify(first)).not.toContain("Creatina");
    let result = "";
    await act(async () => {
      result = await controls.act({ ref: spin!.ref, action: "type", value: "2" }, new AbortController().signal,
        async () => {}, async () => false);
    });
    expect(result).toBe("dispatched");
    expect(dose().getAttribute("aria-valuenow")).toBe("2");
  });

  it("Vita baja la dosis por pasos pero nunca a 0", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Creatina" } });
    const controls = pilot();
    const run = async (value: string) => {
      const spin = controls.observe().nodes.find((node) => node.role === "spinbutton")!;
      let result = "";
      await act(async () => {
        result = await controls.act({ ref: spin.ref, action: "type", value }, new AbortController().signal,
          async () => {}, async () => false);
      });
      return result;
    };
    expect(await run("0,5")).toBe("dispatched");
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
    expect(await run("0")).toBe("unsupported");
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
  });

  it("el tipo y los atajos no quedan a su alcance", () => {
    renderForm();
    const nodes = pages(pilot());
    for (const label of ["Medicamento", "Vitamina D", "Creatina", "Otro"])
      expect(nodes.some((node) => node.name === label)).toBe(false);
    expect(nodes.find((node) => node.role === "spinbutton")).toMatchObject({ name: "Dosis", risk: "free" });
    expect(nodes.filter((node) => node.risk === "free" && node.role === "radio").map((node) => node.name))
      .toEqual(expect.arrayContaining(["g", "mg"]));
  });

  it("con un medicamento la fila de dosis queda bloqueada", () => {
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Medicamento" }));
    const nodes = pages(pilot());
    expect(nodes.some((node) => node.role === "spinbutton" && node.risk !== "blocked")).toBe(false);
    expect(nodes.some((node) => node.name === "Dosis")).toBe(false);
    // Ni el nombre ni Guardar: registrar un medicamento no pasa por Vita.
    expect(nodes.filter((node) => node.risk !== "blocked")).toEqual([]);
  });
});
