import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { ObjectiveWizard } from "../components/objective/ObjectiveWizard";
import { EMPTY_OBJECTIVE_DRAFT, WELLNESS_TERMS_VERSION } from "../domain/draft";
import type { ObjectiveDraft } from "../domain/types";
import { DEFAULT_UNITS, saveUnitPrefs } from "../vitals/unit-prefs";

vi.mock("../../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../../i18n/en.json");
  const t = (key: string, params?: Record<string, string>) => {
    let text = (english as Record<string, string>)[key] ?? key;
    for (const [name, value] of Object.entries(params ?? {})) {
      text = text.replaceAll(`{${name}}`, value);
    }
    return text;
  };
  return { useT: () => t, useI18n: () => ({ t, lang: "en" as const }) };
});

vi.mock("@ionic/react", () => ({
  IonButton: ({
    children,
    onClick,
    disabled,
    type,
  }: {
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    type?: "button" | "submit";
  }) => (
    <button type={type ?? "button"} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  IonInput: ({
    label,
    value,
    helperText,
    onIonInput,
    "data-wl-field": dataField,
  }: {
    label?: string;
    value?: string;
    helperText?: string;
    onIonInput?: (event: { detail: { value: string } }) => void;
    "data-wl-field"?: string;
  }) => (
    <label>
      {label}
      <input
        aria-label={label}
        data-wl-field={dataField}
        value={value ?? ""}
        onChange={(event) =>
          onIonInput?.({ detail: { value: event.target.value } })
        }
      />
      {helperText && <small>{helperText}</small>}
    </label>
  ),
  IonCheckbox: ({
    checked,
    onIonChange,
    children,
    "data-wl-field": dataField,
  }: {
    checked?: boolean;
    onIonChange?: (event: { detail: { checked: boolean } }) => void;
    children?: ReactNode;
    "data-wl-field"?: string;
  }) => (
    <label>
      <input
        type="checkbox"
        data-wl-field={dataField}
        checked={checked ?? false}
        onChange={(event) =>
          onIonChange?.({ detail: { checked: event.target.checked } })
        }
      />
      {children}
    </label>
  ),
  IonBadge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonProgressBar: () => null,
}));

const complete: ObjectiveDraft = {
  ...EMPTY_OBJECTIVE_DRAFT,
  email: "ana@example.com",
  name: "Ana",
  goal: "bajar",
  sex: "F",
  age: 34,
  heightCm: 165,
  weightKg: 72,
  waistCm: 82,
  targetWeightKg: 65,
  activity: 2,
  pace: "m",
  parq: [0, 0, 0, 0, 0, 0, 0],
  nqs: [0, 0, 0, 0, 0, 0],
  terms: {
    version: WELLNESS_TERMS_VERSION,
    acceptedAt: "2026-11-24T15:00:00.000Z",
  },
};

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

function walkToGenerate() {
  for (let step = 0; step < 7; step += 1) next();
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe("ObjectiveWizard (KAN-136)", () => {
  it("muestra los 8 pasos con progreso accesible", () => {
    render(
      <ObjectiveWizard
        draft={complete}
        onChange={vi.fn()}
        gate={{ ok: true, issues: [] }}
        generating={false}
        onGenerate={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Your goal",
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "1",
    );
    expect(screen.getByText("Step 1 of 8")).toBeTruthy();
  });

  it("expone qué meta está seleccionada sin duplicar el nombre accesible", () => {
    const onChange = vi.fn();
    render(
      <ObjectiveWizard
        draft={complete}
        onChange={onChange}
        gate={null}
        generating={false}
        onGenerate={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    const selected = screen.getByRole("button", { name: "Lose weight", pressed: true });
    expect(selected.hasAttribute("aria-label")).toBe(false);
    const other = screen.getByRole("button", { name: "Build muscle", pressed: false });
    fireEvent.click(other);
    expect(onChange).toHaveBeenCalledWith({ goal: "masa" });
  });

  it("edita en pulgadas y libras con un borrador métrico", () => {
    const onChange = vi.fn();
    render(
      <ObjectiveWizard draft={complete} onChange={onChange} gate={null}
        generating={false} onGenerate={vi.fn()} onExit={vi.fn()} />,
    );
    next();
    const weight = screen.getByRole<HTMLInputElement>("textbox", { name: "Current weight (lb)" });
    const height = screen.getByRole<HTMLInputElement>("textbox", { name: "Height (in)" });
    expect(weight.value).toBe("158.73");
    expect(height.value).toBe("64.96");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(weight, { target: { value: "160" } });
    fireEvent.change(height, { target: { value: "65" } });
    expect(onChange.mock.calls[0][0].weightKg).toBeCloseTo(72.5747792, 10);
    expect(onChange.mock.calls[1][0].heightCm).toBeCloseTo(165.1, 10);
  });

  it("respeta la preferencia métrica de Signos Vitales en inglés", () => {
    saveUnitPrefs("patient-id", DEFAULT_UNITS);
    render(
      <ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null}
        generating={false} onGenerate={vi.fn()} onExit={vi.fn()} unitOwner="patient-id" />,
    );
    next();
    const height = screen.getByRole<HTMLInputElement>("textbox", { name: "Height (cm)" });
    expect(height.value).toBe("165");
  });

  it("recorre los 8 pasos y permite generar con la compuerta aprobada", () => {
    const onGenerate = vi.fn();
    render(
      <ObjectiveWizard
        draft={complete}
        onChange={vi.fn()}
        gate={{ ok: true, issues: [] }}
        generating={false}
        onGenerate={onGenerate}
        onExit={vi.fn()}
      />,
    );
    walkToGenerate();
    expect(screen.getByText("Review your choices")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Generate my plan" }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("exige confirmar la consulta cuando hay un Sí en PAR-Q", () => {
    const onChange = vi.fn();
    const draft = {
      ...complete,
      parq: [1, 0, 0, 0, 0, 0, 0] as ObjectiveDraft["parq"],
      doctorConfirmed: false,
    };
    render(
      <ObjectiveWizard
        draft={draft}
        onChange={onChange}
        gate={{ ok: true, issues: [] }}
        generating={false}
        onGenerate={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    for (let step = 0; step < 4; step += 1) next();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Exercise safety",
    );
    expect(screen.getByText("Consult your health professional first")).toBeTruthy();

    next();
    expect(screen.getByRole("alert").textContent).toContain(
      "One of your exercise safety answers requires",
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Exercise safety",
    );

    fireEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith({ doctorConfirmed: true });
  });

  it("avisa del IMC bajo y deja cambiar el objetivo", () => {
    const draft = {
      ...complete,
      weightKg: 45,
      heightCm: 170,
      targetWeightKg: 42,
    };
    render(
      <ObjectiveWizard
        draft={draft}
        onChange={vi.fn()}
        gate={{ ok: true, issues: [] }}
        generating={false}
        onGenerate={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    next();
    expect(screen.getByRole("alert").textContent).toContain(
      "With your current BMI, a weight loss or definition goal is not recommended.",
    );
  });
});

describe("ObjectiveWizard · membresía paso a paso (AWA-110)", () => {
  const h1 = () => screen.getAllByRole("heading", { level: 1 }).map((node) => node.textContent);
  const progress = () => {
    const bar = screen.getByRole("progressbar");
    return `${bar.getAttribute("aria-valuenow")}/${bar.getAttribute("aria-valuemax")}`;
  };
  const back = () => fireEvent.click(screen.getByRole("button", { name: "Go back" }));
  const contacts = { title: "Contactos de emergencia", content: <p>Formulario</p>, error: null };

  /** Mantiene el borrador como lo hace la página: Volver no pierde respuestas. */
  function Harness({ initial, onGenerate = vi.fn(), ...rest }: {
    initial: ObjectiveDraft;
    onGenerate?: () => void;
  } & Partial<Parameters<typeof ObjectiveWizard>[0]>) {
    const [draft, setDraft] = useState(initial);
    return (
      <ObjectiveWizard draft={draft} onChange={(patch) => setDraft((value) => ({ ...value, ...patch }))}
        gate={null} generating={false} onGenerate={onGenerate} presentation="paid" {...rest} />
    );
  }

  it("muestra una sección por pantalla con un progreso exacto", () => {
    const onGenerate = vi.fn();
    render(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null} generating={false}
      onGenerate={onGenerate} presentation="paid" extraSection={contacts} />);
    const seen: string[] = [];
    for (let screenNumber = 1; screenNumber <= 10; screenNumber += 1) {
      expect(progress()).toBe(`${screenNumber}/10`);
      expect(screen.getByText(`Step ${screenNumber} of 10`)).toBeTruthy();
      expect(h1()).toHaveLength(1);
      seen.push(h1()[0] ?? "");
      if (screenNumber === 1) expect(screen.queryByRole("button", { name: "Go back" })).toBeNull();
      else expect(screen.getByRole("button", { name: "Go back" })).toBeTruthy();
      if (screenNumber < 10) next();
    }
    expect(seen).toEqual([
      "Your goal", "Your data", "Emergency contacts", "Activity and pace", "Food preferences",
      "Exercise safety", "Nutrition safety",
      "Terms and wellness notice", ...Array(2).fill("Review your choices"),
    ]);
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Generate my plan" }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("agrupa datos, actividad y cada cuestionario en su pantalla", () => {
    render(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null} generating={false}
      onGenerate={vi.fn()} presentation="paid" />);
    expect(screen.getAllByRole("button", { pressed: true }).map((node) => node.textContent)).toEqual(["Lose weight"]);
    next();
    // Tus datos en una sola pantalla: nombre, sexo, edad y las cuatro medidas.
    expect(h1()).toEqual(["Your data"]);
    expect(screen.getAllByRole("textbox").map((node) => node.getAttribute("aria-label"))).toEqual([
      "Name", "Age (years)", "Height (in)", "Current weight (lb)", "Waist (in)", "Target weight (lb)",
    ]);
    expect(screen.getByRole("button", { name: "Female" })).toBeTruthy();
    // La edad mínima va en la ayuda de Edad, sin aviso aparte.
    expect(screen.getByText("Whole years · 18+")).toBeTruthy();
    expect(screen.queryByText("This plan is available to people aged 18 and over.")).toBeNull();
    next();
    // Nivel de actividad y ritmo del plan en la misma pantalla.
    expect(screen.getByText("How active are you on a typical day?")).toBeTruthy();
    expect(screen.getByText("Plan pace")).toBeTruthy();
    next();
    next();
    // Cada cuestionario de seguridad completo en su pantalla, con sus preguntas numeradas.
    const questions = () => screen.getAllByRole("group").filter((node) => node.classList.contains("wl-question"));
    expect(h1()).toEqual(["Exercise safety"]);
    expect(questions()).toHaveLength(7);
    expect(screen.getByText("7 of 7 answered")).toBeTruthy();
    next();
    expect(h1()).toEqual(["Nutrition safety"]);
    expect(questions()).toHaveLength(6);
  });

  it("valida solo la pantalla actual y Volver conserva las respuestas", () => {
    render(<Harness initial={{ ...EMPTY_OBJECTIVE_DRAFT, name: "Ana", email: "ana@example.com" }} />);
    next();
    expect(screen.getByRole("alert").textContent).toBe("Select your goal.");
    expect(h1()).toEqual(["Your goal"]);
    fireEvent.click(screen.getByRole("button", { name: "Build muscle" }));
    next();
    expect(progress()).toBe("2/9");
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Ana");
    const age = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Age (years)" });
    // En la misma pantalla, el primer error sigue el orden visual: nombre, sexo, edad, medidas.
    fireEvent.change(age(), { target: { value: "17" } });
    next();
    expect(screen.getByRole("alert").textContent).toBe("Select your sex to estimate your energy needs.");
    fireEvent.click(screen.getByRole("button", { name: "Female" }));
    next();
    expect(screen.getByRole("alert").textContent).toBe("This version is for people aged 18 and over.");
    fireEvent.change(age(), { target: { value: "34" } });
    next();
    expect(screen.getByRole("alert").textContent).toBe("Enter your height.");
    expect(progress()).toBe("2/9");

    back();
    expect(screen.getByRole("button", { name: "Build muscle", pressed: true })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    next();
    expect(age().value).toBe("34");
    expect(screen.getByRole("button", { name: "Female", pressed: true })).toBeTruthy();
  });

  it("valida cada pantalla de contactos y la sección completa al salir", () => {
    const steps = [
      { key: "primary", content: <p>Nombre principal</p>, error: "El contacto principal requiere nombre y teléfono." },
      { key: "secondary", content: <p>Contacto opcional</p>, error: null },
    ];
    const { rerender } = render(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null} generating={false}
      onGenerate={vi.fn()} presentation="paid"
      extraSection={{ ...contacts, error: "Revisa los datos de tus contactos de emergencia.", steps }} />);
    for (let screenNumber = 1; screenNumber < 3; screenNumber += 1) next();
    expect(h1()).toEqual(["Emergency contacts"]);
    expect(screen.getByText("Nombre principal")).toBeTruthy();
    expect(screen.queryByText("Formulario")).toBeNull();
    expect(progress()).toBe("3/11");
    next();
    expect(screen.getByRole("alert").textContent).toBe("Your primary contact needs a name and phone number.");
    expect(progress()).toBe("3/11");

    const fixed = [{ ...steps[0], error: null }, steps[1]];
    rerender(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null} generating={false}
      onGenerate={vi.fn()} presentation="paid"
      extraSection={{ ...contacts, error: "Revisa los datos de tus contactos de emergencia.", steps: fixed }} />);
    next();
    expect(screen.getByText("Contacto opcional")).toBeTruthy();
    next();
    // La última pantalla no deja pasar una sección que sigue siendo inválida.
    expect(screen.getByRole("alert").textContent).toBe("Check your emergency contacts’ details.");
    rerender(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={null} generating={false}
      onGenerate={vi.fn()} presentation="paid" extraSection={{ ...contacts, steps: fixed }} />);
    next();
    expect(h1()).toEqual(["Activity and pace"]);
  });

  it("un Sí en PAR-Q pide confirmar la consulta en la misma pantalla", () => {
    render(<Harness initial={{ ...complete, parq: Array(7).fill(null) }} />);
    for (let screenNumber = 1; screenNumber < 5; screenNumber += 1) next();
    expect(h1()).toEqual(["Exercise safety"]);
    expect(progress()).toBe("5/9");
    expect(screen.getByText("0 of 7 answered")).toBeTruthy();
    // Sin responder: el error lleva a la primera pregunta pendiente.
    next();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(progress()).toBe("5/9");
    const yes = screen.getAllByRole("button", { name: "Yes" });
    const no = screen.getAllByRole("button", { name: "No" });
    expect(document.activeElement).toBe(yes[0]);
    fireEvent.click(yes[0]);
    for (const answer of no.slice(1)) fireEvent.click(answer);
    expect(screen.getByText("7 of 7 answered")).toBeTruthy();
    // Un Sí: aviso y confirmación en la misma pantalla; el progreso no cambia.
    expect(screen.getAllByRole("status").map((node) => node.textContent)).toContain("Consult your health professional first");
    expect(progress()).toBe("5/9");
    next();
    expect(screen.getByRole("alert").textContent).toContain("One of your exercise safety answers requires");
    fireEvent.click(screen.getByRole("checkbox"));
    next();
    expect(h1()).toEqual(["Nutrition safety"]);
    expect(progress()).toBe("6/9");
    // Volver conserva las respuestas y cambiar el Sí retira la confirmación.
    back();
    expect(screen.getByRole("button", { name: "Yes", pressed: true })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "No" })[0]);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(progress()).toBe("5/9");
  });

  it("Revisar desde la revisión lleva a la pregunta exacta del problema", () => {
    const gate = {
      ok: false,
      issues: [{ code: "unanswered" as const, step: 5, field: "nqs.3", messageKey: "Responde todas las preguntas de seguridad de la nutrición." }],
    };
    render(<ObjectiveWizard draft={complete} onChange={vi.fn()} gate={gate} generating={false}
      onGenerate={vi.fn()} presentation="paid" />);
    for (let screenNumber = 1; screenNumber < 9; screenNumber += 1) next();
    expect(progress()).toBe("9/9");
    expect(screen.getByRole("button", { name: "Generate my plan" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(h1()).toEqual(["Nutrition safety"]);
    expect(progress()).toBe("6/9");
    // El foco va a la pregunta 4 de la pantalla del cuestionario.
    expect(document.activeElement).toBe(screen.getAllByRole("button", { name: "Yes" })[3]);
  });

  it("el aviso de IMC aparece junto a las medidas y bloquea en la revisión", () => {
    render(<ObjectiveWizard draft={{ ...complete, weightKg: 45, heightCm: 170, targetWeightKg: 42 }}
      onChange={vi.fn()} gate={null} generating={false} onGenerate={vi.fn()} presentation="paid" />);
    for (let screenNumber = 1; screenNumber < 2; screenNumber += 1) next();
    expect(screen.getByText(/With your current BMI/)).toBeTruthy();
    for (let screenNumber = 2; screenNumber < 9; screenNumber += 1) next();
    expect(screen.getByRole("button", { name: "Generate my plan" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(h1()).toEqual(["Your goal"]);
  });
});
