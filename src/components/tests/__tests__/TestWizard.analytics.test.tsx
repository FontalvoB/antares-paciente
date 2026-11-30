/**
 * KAN-177 (hallazgo 5): `bateria_pregunta_mostrada` se dispara cuando un paso
 * de PREGUNTA queda visible, no al abrir la introducción de la batería.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { TestWizard } from "../TestWizard";
import { FALLBACK_THEME, type WizardStep } from "../model";
vi.mock("../../../i18n/I18nContext", () => ({
  useT: () => (text: string) => text,
}));
vi.mock("@capacitor/haptics", () => ({
  Haptics: { impact: () => Promise.resolve() },
  ImpactStyle: { Light: "light" },
}));
vi.mock("framer-motion", () => ({
  useReducedMotion: () => true,
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: {
    div: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    button: ({
      children,
      onClick,
      "aria-label": label,
    }: {
      children: ReactNode;
      onClick: () => void;
      "aria-label"?: string;
    }) => (
      <button aria-label={label} onClick={onClick}>
        {children}
      </button>
    ),
  },
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({
    children,
    onClick,
    disabled,
  }: {
    children: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  }) => (
    <button disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  IonInput: ({
    value,
    "aria-label": label,
  }: {
    value: string | number;
    "aria-label": string;
  }) => <input aria-label={label} value={value} readOnly />,
  IonIcon: () => null,
  IonSpinner: () => null,
  IonProgressBar: () => null,
  IonTextarea: () => null,
}));

const steps: WizardStep[] = [
  {
    kind: "intro",
    key: "intro",
    title: "Inicio",
    sub: "",
    emoji: "",
    minutes: 1,
    count: 1,
  },
  {
    kind: "num",
    key: "height",
    index: 0,
    text: "Estatura",
    emoji: "",
    unit: "cm",
    min: 100,
    max: 220,
    def: 170,
  },
];
const shown = vi.fn();

function renderWizard(props: { initialStep?: number; hidden?: boolean } = {}) {
  return render(
    <TestWizard
      initialStep={props.initialStep ?? 0}
      hidden={props.hidden}
      theme={FALLBACK_THEME}
      steps={steps}
      answers={{ 0: 175 }}
      extras={{ openNotes: [], onOpenNote: vi.fn() }}
      onScale={vi.fn()}
      onNum={vi.fn()}
      onBackendMulti={vi.fn()}
      onComplete={vi.fn()}
      onQuestionShown={shown}
    />,
  );
}

beforeEach(() => {
  cleanup();
  shown.mockClear();
});

describe("bateria_pregunta_mostrada", () => {
  it("abrir la introducción y salir no cuenta como pregunta vista", () => {
    const view = renderWizard();
    expect(screen.getByText("Comenzar evaluación")).toBeTruthy();
    view.unmount();
    expect(shown).not.toHaveBeenCalled();
  });

  it("se dispara al mostrarse la primera pregunta", () => {
    renderWizard();
    fireEvent.click(screen.getByText("Comenzar evaluación"));
    expect(shown).toHaveBeenCalledOnce();
  });

  it("al reanudar en una pregunta se dispara solo si es visible", () => {
    const view = renderWizard({ initialStep: 1, hidden: true });
    expect(shown).not.toHaveBeenCalled();
    view.rerender(
      <TestWizard
        initialStep={1}
        hidden={false}
        theme={FALLBACK_THEME}
        steps={steps}
        answers={{ 0: 175 }}
        extras={{ openNotes: [], onOpenNote: vi.fn() }}
        onScale={vi.fn()}
        onNum={vi.fn()}
        onBackendMulti={vi.fn()}
        onComplete={vi.fn()}
        onQuestionShown={shown}
      />,
    );
    expect(shown).toHaveBeenCalledOnce();
  });
});
