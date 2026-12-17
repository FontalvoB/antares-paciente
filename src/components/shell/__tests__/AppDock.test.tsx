import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppDock } from "../AppDock";
import { PatientLayout } from "../../PatientLayout";
import type { Screen } from "../../../types";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Vitest no sirve CSS (`?raw` llega vacío): se lee el fichero tal cual.
const dockCss = readFileSync(
  resolve(process.cwd(), "src/components/shell/app-dock.css"),
  "utf8",
);

const app = vi.hoisted(() => ({
  screen: "home", flow: "app", openPanic: vi.fn(),
  navigate: vi.fn(),
  openVoice: vi.fn(),
  goBack: vi.fn(),
  voiceOpen: false,
  voiceMinimized: false,
  canGoBack: false,
  backTarget: "home",
  afterBackTarget: undefined,
}));
const vita = vi.hoisted(() => ({ onPress: vi.fn(() => false), open: vi.fn(() => true), expanded: false }));

vi.mock("../../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../../features/wellness/vita", () => ({
  useVitaPanel: () => vita,
  VitaEntry: ({ module }: { module: string }) => <span data-panel-origin={module} />,
}));
vi.mock("../../PatientMenu", () => ({ PatientMenu: () => null }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({ t: (key: string) => key, lang: "es" }),
  useT: () => (key: string) => key,
}));

beforeEach(() => {
  app.screen = "home";
  app.navigate.mockReset();
  app.openVoice.mockReset();
  app.voiceOpen = false;
  app.voiceMinimized = false;
  vita.open.mockReset().mockReturnValue(true);
  vita.expanded = false;
});
afterEach(cleanup);

describe("AppDock: barra de pestañas del shell", () => {
  it("es un nav con nombre único y marca el destino activo con aria-current", () => {
    render(<AppDock current="wellness-diet" />);
    const nav = screen.getByRole("navigation", { name: "Secciones" });
    const current = nav.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain("Nutrición");
    expect(nav.getAttribute("role")).toBeNull();
  });

  it("al cambiar de pestaña remonta los botones afectados y mueve aria-current", () => {
    const { rerender } = render(<AppDock current="home" />);
    const before = screen.getByText("Inicio").closest("ion-button");
    const untouched = screen.getByText("Ejercicio").closest("ion-button");
    rerender(<AppDock current="prof" />);
    const nav = screen.getByRole("navigation", { name: "Secciones" });
    const current = nav.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain("Perfil");
    // IonButton solo hereda aria-* al montar: el que cambia de estado es otro nodo.
    expect(screen.getByText("Inicio").closest("ion-button")).not.toBe(before);
    expect(screen.getByText("Ejercicio").closest("ion-button")).toBe(untouched);
  });

  it("el icono inactivo no lleva el color primario: hereda currentColor del estado", () => {
    render(<AppDock current="wellness-exercise" />);
    const nav = screen.getByRole("navigation", { name: "Secciones" });
    const items = [...nav.querySelectorAll("ion-button.hm2-dock-item")];
    expect(items).toHaveLength(4);
    for (const item of items) {
      // Sin <img> con color fijo: SVG en línea pintado con currentColor.
      expect(item.querySelector("img")).toBeNull();
      const paint = [...item.querySelectorAll("svg *")].flatMap((node) =>
        ["fill", "stroke"]
          .map((attr) => node.getAttribute(attr))
          .filter((value): value is string => value !== null),
      );
      expect(paint.length).toBeGreaterThan(0);
      expect(paint.every((v) => v === "currentColor" || v === "none")).toBe(true);
    }
    const inactive = items.filter((i) => !i.classList.contains("is-current"));
    expect(inactive.map((i) => i.textContent)).toEqual(["Inicio", "Nutrición", "Perfil"]);
    // El primario solo se asigna al color del destino activo.
    const primaryRules = dockCss
      .split("}")
      .filter((rule) => /--color:\s*var\(--ui-primary\)/.test(rule));
    expect(primaryRules).toHaveLength(1);
    expect(primaryRules[0]).toContain(".is-current");
  });

  it("el activo tiene una señal que no es color: pastilla tras el icono", () => {
    expect(dockCss).toMatch(
      /\.hm2-dock-item\.is-current \.hm2-dock-item-icon \{ background: var\(--ui-primary-soft\); \}/,
    );
    expect(dockCss).toMatch(/\.hm2-dock-item\.ion-focused \{[^}]*var\(--ui-focus\)/);
  });

  it("app-dock.css no lleva colores, duraciones ni z-index literales (contrato de tokens)", () => {
    const code = dockCss.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|\d+ms\b/i);
    expect(code).not.toMatch(/z-index:\s*\d/);
  });

  it("navega a las otras pestañas y no re-navega a la activa", () => {
    render(<AppDock current="home" />);
    fireEvent.click(screen.getByText("Inicio"));
    expect(app.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Perfil"));
    expect(app.navigate).toHaveBeenCalledWith("prof");
    fireEvent.click(screen.getByText("Ejercicio"));
    expect(app.navigate).toHaveBeenLastCalledWith("wellness-exercise");
  });

  it("el orbe abre el panel de Vita y refleja su estado en aria-expanded", () => {
    const { rerender } = render(<AppDock current="home" />);
    const orb = screen.getByRole("button", {
      name: "Hablar con Vita",
    });
    expect(orb.tagName).toBe("BUTTON");
    expect(orb.getAttribute("aria-haspopup")).toBe("dialog");
    expect(orb.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(orb, { key: "Enter", shiftKey: true });
    expect(vita.open).toHaveBeenCalledOnce();
    expect(app.openVoice).not.toHaveBeenCalled();
    vita.expanded = true;
    rerender(<AppDock current="home" />);
    expect(orb.getAttribute("aria-expanded")).toBe("true");
  });

  it("conserva el orbe entre rutas y entrega solo una solicitud al receptor de voz", () => {
    const requests: unknown[] = [];
    const receive = (event: Event) => {
      event.preventDefault();
      requests.push((event as CustomEvent).detail);
    };
    window.addEventListener("vita:open", receive);
    try {
      const { rerender } = render(<AppDock current="home" />);
      const orb = screen.getByRole("button", { name: "Hablar con Vita" });
      rerender(<AppDock current="wellness-exercise" />);
      expect(screen.getByRole("button", { name: "Hablar con Vita" })).toBe(orb);
      fireEvent.click(orb);
      expect(requests).toEqual([{ mode: "voice", autoStart: true, context: { source: "exercise", screen: "wellness-exercise" } }]);
      expect(app.openVoice).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("vita:open", receive);
    }
  });

  it("sin panel montado abre la voz directamente", () => {
    vita.open.mockReturnValue(false);
    render(<AppDock current="prof" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Hablar con Vita" }),
    );
    expect(app.openVoice).toHaveBeenCalledOnce();
  });

  it("con una llamada minimizada, el orbe la restaura", () => {
    app.voiceOpen = true;
    app.voiceMinimized = true;
    vita.expanded = true;
    render(<AppDock current="home" />);
    const orb = screen.getByRole("button", { name: "Restaurar llamada" });
    expect(orb.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(orb);
    expect(app.openVoice).toHaveBeenCalledOnce();
    expect(vita.open).not.toHaveBeenCalled();
  });
});

describe("PatientLayout monta el dock una sola vez", () => {
  const docks = () =>
    screen.queryAllByRole("navigation", { name: "Secciones" });

  it.each(["home", "wellness-diet", "wellness-exercise", "prof"] as Screen[])(
    "en la pestaña %s",
    (tab) => {
      render(
        <PatientLayout screen={tab}>
          <p>página</p>
        </PatientLayout>,
      );
      expect(docks()).toHaveLength(1);
      // Vive en el pie fijo, no dentro de la página que viaja con el gesto.
      expect(docks()[0].closest(".patient-footer")).toBeTruthy();
      expect(docks()[0].querySelector('[aria-current="page"]')).toBeTruthy();
    },
  );

  it.each(["protocol", "com", "medications", "wellness-vitals"] as Screen[])(
    "en %s conserva las cuatro salidas sin marcar una pestaña incorrecta",
    (child) => {
      render(
        <PatientLayout screen={child}>
          <p>página</p>
        </PatientLayout>,
      );
      expect(docks()).toHaveLength(1);
      expect(docks()[0].querySelector('[aria-current="page"]')).toBeNull();
      fireEvent.click(screen.getByText("Inicio"));
      expect(app.navigate).toHaveBeenCalledWith("home");
      fireEvent.click(screen.getByRole("button", { name: "Hablar con Vita" }));
      expect(app.openVoice).toHaveBeenCalledOnce();
    },
  );

  it.each([["weight", "wellness-health"], ["symptoms", "wellness-symptoms"]] as const)("monta un único panel contextual en %s", (module, view) => {
    const { container } = render(<PatientLayout screen={view}><p>página</p></PatientLayout>);
    const panels = container.querySelectorAll("[data-panel-origin]");
    expect(panels).toHaveLength(1);
    expect(panels[0].getAttribute("data-panel-origin")).toBe(module);
    const orb = screen.getByRole("button", { name: "Hablar con Vita" });
    vi.useFakeTimers();
    try {
      const pointer = { button: 0, pointerId: 1, isPrimary: true, clientX: 20, clientY: 20 };
      fireEvent.pointerDown(orb, pointer);
      act(() => { vi.advanceTimersByTime(550); });
      fireEvent.pointerUp(orb, pointer);
      fireEvent.click(orb, { detail: 1 });
      expect(vita.open).toHaveBeenCalledOnce();
      fireEvent.keyDown(orb, { key: "Enter", shiftKey: true });
      expect(vita.open).toHaveBeenCalledTimes(2);
      expect(app.openVoice).not.toHaveBeenCalled();
      fireEvent.click(orb, { detail: 0 });
      expect(app.openVoice).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });

  it.each(["home", "prof"])("pide voz de Evaluaciones desde %s con la pantalla real", origin => {
    app.screen = origin;
    const receive = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("vita:open", receive);
    try {
      render(<PatientLayout guidedModule="assessments"><p>Evaluaciones</p></PatientLayout>);
      fireEvent.click(screen.getByRole("button", { name: "Hablar con Vita" }));
      expect(receive).toHaveBeenCalledOnce();
      expect((receive.mock.calls[0][0] as CustomEvent).detail).toEqual({
        mode: "voice", autoStart: true, context: { source: "assessments", screen: origin },
      });
      expect(app.openVoice).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("vita:open", receive);
    }
  });

  it("no en un módulo guiado aunque la pantalla de fondo sea una pestaña", () => {
    render(
      <PatientLayout screen="home" guidedModule="goal">
        <p>página</p>
      </PatientLayout>,
    );
    expect(docks()).toHaveLength(0);
  });
});

it("el orbe comparte la perla de Inicio y distingue toque, pulsación larga y desplazamiento", () => {
  vi.useFakeTimers();
  try {
    const onPress = vi.fn();
    const onLongPress = vi.fn();
    const layout = (state: "idle" | "listening" | "thinking" | "speaking") => (
      <PatientLayout screen="home" vitaOrb={{ state, onPress, onLongPress }}>
        <p>Inicio</p>
      </PatientLayout>
    );
    const { rerender } = render(layout("idle"));
    const orb = screen.getByRole("button", { name: "Hablar con Vita" });
    expect(orb.querySelector('[data-expression="rest"]')).toBeTruthy();
    rerender(layout("listening"));
    expect(orb.querySelector('[data-orb-size="dock"][data-expression="listening"]')).toBeTruthy();
    expect(orb.querySelector(".hm2-dock-ring")).toBeNull();
    const pointer = { button: 0, pointerId: 1, isPrimary: true, clientX: 20, clientY: 20 };
    fireEvent.pointerDown(orb, pointer);
    expect(orb.dataset.pressed).toBe("true");
    fireEvent.pointerUp(orb, pointer);
    expect(orb.dataset.pressed).toBeUndefined();
    fireEvent.click(orb, { detail: 1 });
    expect(onPress).toHaveBeenCalledOnce();
    fireEvent.pointerDown(orb, pointer);
    act(() => { vi.advanceTimersByTime(550); });
    fireEvent.pointerUp(orb, pointer);
    expect(onLongPress).toHaveBeenCalledOnce();
    rerender(layout("thinking"));
    expect(orb.querySelector('[data-expression="thinking"]')).toBeTruthy();
    rerender(layout("speaking"));
    expect(orb.querySelector('[data-expression="speaking"]')).toBeTruthy();
    fireEvent.pointerUp(orb, pointer);
    fireEvent.click(orb, { detail: 1 });
    fireEvent.pointerDown(orb, pointer);
    act(() => { vi.advanceTimersByTime(550); });
    fireEvent.pointerMove(orb, { ...pointer, clientY: 55 });
    expect(orb.dataset.pressed).toBeUndefined();
    expect(orb.style.transform).toContain("translate3d");
    act(() => { vi.advanceTimersByTime(550); });
    fireEvent.pointerUp(orb, pointer);
    fireEvent.click(orb, { detail: 1 });
    expect(orb.getAttribute("data-edge")).toBe("right");
    expect(onLongPress).toHaveBeenCalledOnce();
    expect(onPress).toHaveBeenCalledOnce();
    expect(vita.open).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});
