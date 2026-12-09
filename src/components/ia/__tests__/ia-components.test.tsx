import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render as baseRender, screen } from "@testing-library/react";
import { I18nProvider } from "../../../i18n/I18nContext";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

const haptic = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock("../../../services/haptics", () => ({
  selection: () => haptic.calls.push("selection"),
  light: () => haptic.calls.push("light"),
  success: () => haptic.calls.push("success"),
  warning: () => haptic.calls.push("warning"),
}));

const modalProps = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonButton: ({ children, ...props }: ComponentProps<"button">) => <button type="button" {...props}>{children}</button>,
  IonIcon: () => null,
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonModal: ({ children, ...props }: Record<string, unknown> & { children: ReactNode }) => {
    modalProps.last = props;
    return props.isOpen ? <div role="dialog">{children}</div> : null;
  },
}));

import { BottomSheet, ChipGroup, GlassCard, ProgressRing, ScaleChoice, Stepper } from "..";
import type { ScaleChoiceOption } from "..";

const MOODS: ScaleChoiceOption<number>[] = [
  { value: 1, label: "Muy mal", face: "very-bad" },
  { value: 2, label: "Mal", face: "bad" },
  { value: 3, label: "Normal", face: "neutral" },
  { value: 4, label: "Bien", face: "good" },
  { value: 5, label: "Genial", face: "great" },
];


const render: typeof baseRender = ((ui: Parameters<typeof baseRender>[0]) =>
  baseRender(ui, { wrapper: I18nProvider })) as typeof baseRender;

function mockMedia(matches: (query: string) => boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  haptic.calls.length = 0;
  mockMedia(() => false);
});
afterEach(() => vi.unstubAllGlobals());

describe("ScaleChoice", () => {
  function Mood() {
    const [value, setValue] = useState<number | undefined>(4);
    return <ScaleChoice label="¿Cómo te sentiste hoy?" options={MOODS} value={value} onChange={setValue} />;
  }

  it("selecciona con tap y flechas, con un haptic por cambio", () => {
    render(<Mood />);
    const group = screen.getByRole("radiogroup", { name: "¿Cómo te sentiste hoy?" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Bien" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Mal" }).tabIndex).toBe(-1);

    fireEvent.click(screen.getByRole("radio", { name: "Genial" }));
    expect(screen.getByRole("radio", { name: "Genial" }).getAttribute("aria-checked")).toBe("true");
    // Tocar la cara ya elegida no repite el haptic.
    fireEvent.click(screen.getByRole("radio", { name: "Genial" }));
    fireEvent.keyDown(screen.getByRole("radio", { name: "Genial" }), { key: "ArrowRight" });
    expect(screen.getByRole("radio", { name: "Muy mal" }).getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Muy mal" }));
    expect(haptic.calls).toEqual(["selection", "selection"]);
  });
});

describe("ChipGroup", () => {
  function Symptoms() {
    const [value, setValue] = useState<string[]>(["fatiga"]);
    return (
      <ChipGroup
        multiple
        label="¿Algo más hoy?"
        options={[{ value: "mareo", label: "Mareo" }, { value: "fatiga", label: "Fatiga" }]}
        value={value}
        onChange={setValue}
      />
    );
  }

  function Unit() {
    const [value, setValue] = useState<"g" | "mg">("g");
    return (
      <ChipGroup label="Unidad" options={[{ value: "g", label: "g" }, { value: "mg", label: "mg" }]} value={value} onChange={setValue} />
    );
  }

  it("alterna chips múltiples con tap y teclado", () => {
    render(<Symptoms />);
    expect(screen.getByRole("group", { name: "¿Algo más hoy?" })).toBeTruthy();
    const mareo = screen.getByRole("checkbox", { name: "Mareo" });
    fireEvent.click(mareo);
    expect(mareo.getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(screen.getByRole("checkbox", { name: "Fatiga" }), { key: " " });
    expect(screen.getByRole("checkbox", { name: "Fatiga" }).getAttribute("aria-checked")).toBe("false");
    expect(haptic.calls).toEqual(["selection", "selection"]);
  });

  it("en modo único se comporta como radiogroup", () => {
    render(<Unit />);
    const mg = screen.getByRole("radio", { name: "mg" });
    expect(mg.tabIndex).toBe(-1);
    fireEvent.keyDown(screen.getByRole("radio", { name: "g" }), { key: "ArrowRight" });
    expect(mg.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(mg);
    expect(haptic.calls).toEqual(["selection"]);
  });
});

describe("Stepper", () => {
  function Pain() {
    const [value, setValue] = useState(9);
    return <Stepper label="Dolor" value={value} min={0} max={10} format={(v) => `${v} / 10`} onChange={setValue} />;
  }

  it("respeta los límites, expone el valor y da un haptic por paso", () => {
    render(<Pain />);
    const spin = screen.getByRole("spinbutton", { name: "Dolor" });
    expect(spin.getAttribute("aria-valuetext")).toBe("9 / 10");
    fireEvent.click(screen.getByRole("button", { name: "Aumentar Dolor" }));
    expect(spin.getAttribute("aria-valuenow")).toBe("10");
    expect((screen.getByRole("button", { name: "Aumentar Dolor" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(spin, { key: "ArrowUp" });
    fireEvent.keyDown(spin, { key: "Home" });
    expect(spin.getAttribute("aria-valuenow")).toBe("0");
    expect((screen.getByRole("button", { name: "Disminuir Dolor" }) as HTMLButtonElement).disabled).toBe(true);
    expect(haptic.calls).toEqual(["selection", "selection"]);
  });
});

describe("GlassCard", () => {
  it("se vuelve opaca con prefers-reduced-transparency", () => {
    const { rerender } = render(<GlassCard data-testid="card" />);
    expect(screen.getByTestId("card").hasAttribute("data-opaque")).toBe(false);
    mockMedia((query) => query.includes("reduced-transparency"));
    rerender(<GlassCard data-testid="card" key="opaque" />);
    expect(screen.getByTestId("card").hasAttribute("data-opaque")).toBe(true);
  });
});

describe("ProgressRing", () => {
  it("expone el progreso acotado entre 0 y 100", () => {
    render(<ProgressRing value={1.4} label="Pasos del protocolo" valueText="5 de 5" />);
    const ring = screen.getByRole("progressbar", { name: "Pasos del protocolo" });
    expect(ring.getAttribute("aria-valuenow")).toBe("100");
    expect(ring.getAttribute("aria-valuetext")).toBe("5 de 5");
  });
});

describe("BottomSheet", () => {
  it("es un IonModal sin breakpoints nativos, con la física y las animaciones propias", () => {
    const dismiss = vi.fn();
    render(<BottomSheet isOpen title="Registrar suplemento" onDismiss={dismiss}>contenido</BottomSheet>);
    expect(screen.getByRole("heading", { name: "Registrar suplemento" })).toBeTruthy();
    expect(modalProps.last.breakpoints).toBeUndefined();
    expect(modalProps.last.initialBreakpoint).toBeUndefined();
    expect(modalProps.last.handle).toBeUndefined();
    expect(typeof modalProps.last.enterAnimation).toBe("function");
    expect(typeof modalProps.last.leaveAnimation).toBe("function");
    expect(document.querySelector(".ia-sheet-surface")).toBeTruthy();
    (modalProps.last.onDidDismiss as () => void)();
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("tiene un asa accesible que alterna medium y large", () => {
    render(<BottomSheet isOpen title="Registrar suplemento" onDismiss={() => undefined}>x</BottomSheet>);
    const handle = screen.getByRole("button", { name: "Ajustar el tamaño de la hoja" });
    expect(handle.tagName).toBe("BUTTON");
    fireEvent.click(handle);
    // Sin layout en el DOM de prueba la altura es 0; lo comprobable aquí es que
    // el asa no dispara haptic (solo soltar un arrastre lo hace).
    expect(haptic.calls).toEqual([]);
  });

  it("con un solo detent el asa es decorativa", () => {
    render(<BottomSheet isOpen title="Detalle" detents={["medium"]} initialDetent="medium" onDismiss={() => undefined}>x</BottomSheet>);
    expect(screen.queryByRole("button", { name: "Ajustar el tamaño de la hoja" })).toBeNull();
    expect(document.querySelector(".ia-sheet-handle")?.getAttribute("aria-hidden")).toBe("true");
  });
});

