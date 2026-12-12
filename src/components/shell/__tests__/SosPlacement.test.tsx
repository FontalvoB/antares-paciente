import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppDock } from "../AppDock";
import { SosAccessEnabled } from "../../patient-footer";

const openPanic = vi.fn();
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ flow: "app", user: {}, panicOpen: false, openPanic }),
}));
vi.mock("../../../features/wellness/vita", () => ({ useVitaPanel: () => ({ expanded: false }) }));
vi.mock("../../brand/DockVitaOrb", () => ({ DockVitaOrb: () => null }));
vi.mock("../../../i18n/I18nContext", () => ({
  useT: () => (key: string) => key, useI18n: () => ({ t: (key: string) => key }),
}));
afterEach(() => { cleanup(); openPanic.mockClear(); });

it("mantiene un único SOS en la tercera posición al navegar y al abrir una alerta", () => {
  const { rerender } = render(<AppDock current="home" />);
  const button = screen.getByLabelText("Abrir SOS de emergencia");
  expect(screen.getByRole("navigation").children[2]).toBe(button);
  fireEvent.click(button);
  expect(openPanic).toHaveBeenCalledOnce();
  const alert = document.body.appendChild(document.createElement("ion-alert"));
  rerender(<AppDock current="prof" />);
  expect(alert.querySelector("[data-sos-access]")).toBeNull();
  alert.remove();
  expect(screen.getByRole("navigation").children[2]).toBe(screen.getByLabelText("Abrir SOS de emergencia"));
});

it("respeta el bloqueo de acceso durante el consentimiento", () => {
  render(<SosAccessEnabled.Provider value={false}><AppDock current="home" /></SosAccessEnabled.Provider>);
  expect(screen.queryByLabelText("Abrir SOS de emergencia")).toBeNull();
});
