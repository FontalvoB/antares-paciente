import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppDock } from "../AppDock";
import { PatientLayout } from "../../PatientLayout";
import type { Screen } from "../../../types";

const app = vi.hoisted(() => ({
  navigate: vi.fn(),
  openVoice: vi.fn(),
  goBack: vi.fn(),
  voiceOpen: false,
  voiceMinimized: false,
  canGoBack: false,
  backTarget: "home",
  afterBackTarget: undefined,
}));
const vita = vi.hoisted(() => ({ open: vi.fn(() => true), expanded: false }));

vi.mock("../../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../../features/wellness/vita", () => ({
  useVitaPanel: () => vita,
  VitaEntry: () => null,
}));
vi.mock("../../PatientMenu", () => ({ PatientMenu: () => null }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({ t: (key: string) => key, lang: "es" }),
  useT: () => (key: string) => key,
}));

beforeEach(() => {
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
      name: "Abrir conversación con Vita",
    });
    expect(orb.tagName).toBe("BUTTON");
    expect(orb.getAttribute("aria-haspopup")).toBe("dialog");
    expect(orb.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(orb);
    expect(vita.open).toHaveBeenCalledOnce();
    expect(app.openVoice).not.toHaveBeenCalled();
    vita.expanded = true;
    rerender(<AppDock current="home" />);
    expect(orb.getAttribute("aria-expanded")).toBe("true");
  });

  it("sin panel montado abre la voz directamente", () => {
    vita.open.mockReturnValue(false);
    render(<AppDock current="prof" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir conversación con Vita" }),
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
    "no en la pantalla hija %s",
    (child) => {
      render(
        <PatientLayout screen={child}>
          <p>página</p>
        </PatientLayout>,
      );
      expect(docks()).toHaveLength(0);
    },
  );

  it("no en un módulo guiado aunque la pantalla de fondo sea una pestaña", () => {
    render(
      <PatientLayout screen="home" guidedModule="goal">
        <p>página</p>
      </PatientLayout>,
    );
    expect(docks()).toHaveLength(0);
  });
});
