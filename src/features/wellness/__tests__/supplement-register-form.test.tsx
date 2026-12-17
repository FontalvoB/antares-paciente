import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "../../../i18n/I18nContext";
import { Stepper } from "../../../components/ia/Stepper";
import { SupplementRegisterForm, validateSupplement } from "../supplements/SupplementRegisterSheet";
import { VisibleControls } from "../vita/visible";

const create = vi.fn().mockResolvedValue({});
const saved = vi.fn();
const catalog = vi.fn().mockResolvedValue([]);
vi.mock("../../../utils/medicationsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../utils/medicationsApi")>()),
  createMyMedication: (...args: unknown[]) => create(...args),
  searchMedicationCatalog: (...args: unknown[]) => catalog(...args),
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  // Campo nativo: el formulario se prueba sin el web component.
  IonInput: ({ label, value, onIonInput }: { label?: string; value?: string; onIonInput?: (e: { detail: { value: string } }) => void }) =>
    <input type="text" aria-label={label} value={value ?? ""} onChange={(e) => onIonInput?.({ detail: { value: e.target.value } })} />,
}));

const renderForm = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <I18nProvider>
      <MotionConfig skipAnimations>
        <SupplementRegisterForm owner="u1" onSaved={saved}
          frame={({ body, footer, title }) => <main><h1>{title}</h1>{body}{footer}</main>} />
      </MotionConfig>
    </I18nProvider>
  </QueryClientProvider>,
);
const dose = () => screen.getByRole("spinbutton", { name: "Dosis" }) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByText(/^Guardar (suplemento|vitamina|medicamento)$/));
const minus = (label = "Dosis") =>
  document.querySelector(`ion-button[aria-label="Disminuir ${label}"]`) as HTMLIonButtonElement;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  catalog.mockResolvedValue([]);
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

  it("la dosis se escribe en un campo sin − ni + y ↓ nunca la lleva a 0 (AWA-236)", () => {
    renderForm();
    expect(document.querySelector(".sp-dose-row .ia-stepper-button")).toBeNull();
    expect(dose().getAttribute("inputmode")).toBe("decimal");
    expect(dose().getAttribute("aria-valuenow")).toBe("1");
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
    // Desde 0,5 con paso 0,5: ↓ no hace nada.
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.5");
    fireEvent.change(dose(), { target: { value: "0,25" } });
    fireEvent.keyDown(dose(), { key: "ArrowDown" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.25");
    fireEvent.keyDown(dose(), { key: "ArrowUp" });
    expect(dose().getAttribute("aria-valuenow")).toBe("0.75");
    // Un número grande se escribe directo.
    fireEvent.change(dose(), { target: { value: "1500" } });
    expect(dose().getAttribute("aria-valuenow")).toBe("1500");
  });

  it("valida hasta 4 decimales", () => {
    expect(validateSupplement("Zinc", 1.23456, "08:00")).toBe("Usa como máximo 4 decimales en la dosis.");
    expect(validateSupplement("Zinc", 1.2345, "08:00")).toBeNull();
    expect(validateSupplement(" ", 1, "08:00", "medication")).toBe("Escribe el nombre del medicamento.");
  });
});

describe("Lista y nombre libre (AWA-236)", () => {
  it("lista frecuentes, filtra sin tildes y deja ver todos", () => {
    renderForm();
    expect(screen.getByText("Vitamina D")).toBeTruthy();
    expect(screen.queryByText("Potasio")).toBeNull();
    fireEvent.click(screen.getByText(/^Ver los \d+ frecuentes$/));
    expect(screen.getByText("Potasio")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "acido" } });
    expect(screen.getByText("Ácido fólico")).toBeTruthy();
    expect(screen.queryByText("Magnesio")).toBeNull();
  });

  it("sin resultados ofrece usar el nombre escrito y lo guarda tal cual", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Nombre del suplemento"), { target: { value: "Ashwagandha" } });
    expect(screen.getByText("No está en la lista.")).toBeTruthy();
    fireEvent.click(screen.getByText("Usar «Ashwagandha»"));
    // La lista se aparta al confirmar el nombre.
    expect(screen.queryByText("No está en la lista.")).toBeNull();
    fireEvent.change(dose(), { target: { value: "600" } });
    fireEvent.click(screen.getByRole("radio", { name: "mg" }));
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("supplement"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({
      name: "Ashwagandha", productType: "supplement", dosage: 600, unit: "mg", medicationId: null,
    }));
  });

  it("con Vitamina solo lista vitaminas", () => {
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Vitamina" }));
    expect(screen.getByText("Vitamina D")).toBeTruthy();
    expect(screen.queryByText("Magnesio")).toBeNull();
  });

  it("un medicamento se elige del catálogo existente sin proponer la dosis", async () => {
    catalog.mockResolvedValue([
      { id: "rx-1", rxCui: "rx-1", name: "Metformina", strength: "850 mg", doseForm: "Tableta", doseUnit: "MG", route: "oral", dosage: 850 },
    ]);
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Medicamento" }));
    expect(screen.getByText("Escribe al menos 2 letras para buscar en el catálogo.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Nombre del medicamento"), { target: { value: "Metf" } });
    fireEvent.click(await screen.findByText("Metformina"));
    expect(catalog).toHaveBeenCalledWith("u1", "Metf", expect.anything());
    expect((screen.getByLabelText("Nombre del medicamento") as HTMLInputElement).value).toBe("Metformina");
    expect(dose().getAttribute("aria-valuenow")).toBe("1");
    expect(screen.getByRole("radio", { name: "mg" }).getAttribute("aria-checked")).toBe("true");
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("medication"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({
      name: "Metformina", productType: "medication", rxCui: "rx-1", medicationId: null, route: "oral", unit: "mg", dosage: 1,
    }));
  });

  it("con muchos resultados muestra 6 y deja el nombre libre a mano", async () => {
    catalog.mockResolvedValue(Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, name: `Metformina ${i + 1}` })));
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Medicamento" }));
    fireEvent.change(screen.getByLabelText("Nombre del medicamento"), { target: { value: "Metf" } });
    expect(await screen.findByText("Metformina 6")).toBeTruthy();
    expect(screen.queryByText("Metformina 7")).toBeNull();
    expect(screen.getByText("Usar «Metf»")).toBeTruthy();
    fireEvent.click(screen.getByText("Ver los 9 resultados"));
    expect(screen.getByText("Metformina 9")).toBeTruthy();
    // Uno del catálogo propio (sin RxCUI) se guarda con su id.
    fireEvent.click(screen.getByText("Metformina 9"));
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("medication"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({ name: "Metformina 9", medicationId: "m8" }));
  });

  it("si el catálogo falla se puede seguir con el nombre escrito", async () => {
    catalog.mockRejectedValue(new Error("offline"));
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Medicamento" }));
    fireEvent.change(screen.getByLabelText("Nombre del medicamento"), { target: { value: "Losartán" } });
    expect(await screen.findByText(/No pudimos buscar en el catálogo/)).toBeTruthy();
    fireEvent.click(screen.getByText("Usar «Losartán»"));
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("medication"));
    expect(create).toHaveBeenCalledWith("u1", expect.objectContaining({ name: "Losartán", medicationId: null }));
    expect(create.mock.calls[0][1]).not.toHaveProperty("rxCui");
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

  it("el tipo y la lista no quedan a su alcance", () => {
    renderForm();
    const nodes = pages(pilot());
    for (const label of ["Medicamento", "Vitamina D", "Creatina", "Magnesio"])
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
